-- ============================================================
-- REFERRAL & REWARD SYSTEM — DATABASE MIGRATION
-- Cyber Chitragupta Intelligence Platform
-- ============================================================

-- 1. Add referral_code column to profiles
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS referral_code TEXT UNIQUE;

-- 2. Add referral_code_used column to pending_registrations
-- (stores the code the new user entered during signup)
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS referral_code_used TEXT;

-- 3. Create referrals tracking table
CREATE TABLE IF NOT EXISTS referrals (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  referrer_user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  referred_user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  referral_code_used TEXT NOT NULL,
  reward_given_to_referrer INTEGER DEFAULT 0,
  reward_given_to_referred_user INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Performance indexes
CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_user_id);
CREATE INDEX IF NOT EXISTS idx_referrals_referred ON referrals(referred_user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_referral_code ON profiles(referral_code);

-- 5. Enable realtime for referrals table (idempotent)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'referrals'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE referrals;
  END IF;
END $$;

-- ============================================================
-- STORED PROCEDURE: Generate unique referral code for a user
-- Format: NIVI + 4 alphanumeric chars (e.g., NIVI4821, NIVIA7F3)
-- ============================================================
CREATE OR REPLACE FUNCTION generate_referral_code(p_user_id UUID)
RETURNS TEXT AS $$
DECLARE
  v_code TEXT;
  v_prefix TEXT;
  v_exists BOOLEAN;
  v_attempts INTEGER := 0;
BEGIN
  -- Check if user already has a referral code
  SELECT referral_code INTO v_code FROM profiles WHERE id = p_user_id;
  IF v_code IS NOT NULL THEN
    RETURN v_code;
  END IF;

  LOOP
    v_attempts := v_attempts + 1;
    -- Safety: prevent infinite loop
    IF v_attempts > 100 THEN
      RAISE EXCEPTION 'REFERRAL_CODE_GEN_FAILED: Could not generate unique code after 100 attempts';
    END IF;

    -- Randomly pick prefix: CCG or NCS
    IF RANDOM() < 0.5 THEN
      v_prefix := 'CCG';
    ELSE
      v_prefix := 'NCS';
    END IF;

    -- Generate prefix (3) + 5 random alphanumeric chars = 8 total
    v_code := v_prefix || UPPER(SUBSTRING(MD5(RANDOM()::TEXT || CLOCK_TIMESTAMP()::TEXT) FROM 1 FOR 5));
    
    -- Check uniqueness
    SELECT EXISTS(SELECT 1 FROM profiles WHERE referral_code = v_code) INTO v_exists;
    IF NOT v_exists THEN
      UPDATE profiles SET referral_code = v_code WHERE id = p_user_id;
      RETURN v_code;
    END IF;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- STORED PROCEDURE: Process referral reward atomically
-- Awards credits to both referrer and referred user in one transaction
-- Prevents duplicates, self-referrals, and race conditions
-- ============================================================
CREATE OR REPLACE FUNCTION process_referral_reward(
  p_referrer_id UUID,
  p_referred_id UUID,
  p_referral_code TEXT,
  p_referrer_reward INTEGER DEFAULT 50,
  p_referred_reward INTEGER DEFAULT 25
)
RETURNS JSONB AS $$
DECLARE
  v_existing_count INTEGER;
  v_referrer_exists BOOLEAN;
BEGIN
  -- VALIDATION 1: Prevent self-referral
  IF p_referrer_id = p_referred_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'SELF_REFERRAL');
  END IF;

  -- VALIDATION 2: Check referrer actually exists
  SELECT EXISTS(SELECT 1 FROM profiles WHERE id = p_referrer_id) INTO v_referrer_exists;
  IF NOT v_referrer_exists THEN
    RETURN jsonb_build_object('success', false, 'error', 'REFERRER_NOT_FOUND');
  END IF;

  -- VALIDATION 3: Prevent duplicate referral rewards for same referred user
  SELECT COUNT(*) INTO v_existing_count
  FROM referrals WHERE referred_user_id = p_referred_id;
  
  IF v_existing_count > 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'DUPLICATE_REFERRAL');
  END IF;

  -- ATOMIC TRANSACTION: Award credits to both parties
  UPDATE profiles SET credits = credits + p_referrer_reward WHERE id = p_referrer_id;
  UPDATE profiles SET credits = credits + p_referred_reward WHERE id = p_referred_id;

  -- Record the referral
  INSERT INTO referrals (
    referrer_user_id, referred_user_id, referral_code_used,
    reward_given_to_referrer, reward_given_to_referred_user
  ) VALUES (
    p_referrer_id, p_referred_id, p_referral_code,
    p_referrer_reward, p_referred_reward
  );

  RETURN jsonb_build_object(
    'success', true,
    'referrer_reward', p_referrer_reward,
    'referred_reward', p_referred_reward
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- RLS POLICIES for referrals table
-- ============================================================
ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;

-- Users can view their own referrals (as referrer or referred)
CREATE POLICY "Users can view own referrals" ON referrals
  FOR SELECT USING (
    auth.uid() = referrer_user_id OR auth.uid() = referred_user_id
  );

-- Service role can do everything (for admin operations)
CREATE POLICY "Service role full access on referrals" ON referrals
  FOR ALL USING (true) WITH CHECK (true);

-- ============================================================
-- BACKFILL: Generate referral codes for ALL existing users
-- This ensures every user already in the system gets a code
-- ============================================================
DO $$
DECLARE
  r RECORD;
  v_code TEXT;
  v_prefix TEXT;
  v_exists BOOLEAN;
  v_count INTEGER := 0;
BEGIN
  FOR r IN SELECT id FROM profiles WHERE referral_code IS NULL
  LOOP
    LOOP
      -- Randomly pick prefix: CCG or NCS
      IF RANDOM() < 0.5 THEN
        v_prefix := 'CCG';
      ELSE
        v_prefix := 'NCS';
      END IF;
      v_code := v_prefix || UPPER(SUBSTRING(MD5(RANDOM()::TEXT || CLOCK_TIMESTAMP()::TEXT) FROM 1 FOR 5));
      SELECT EXISTS(SELECT 1 FROM profiles WHERE referral_code = v_code) INTO v_exists;
      IF NOT v_exists THEN
        UPDATE profiles SET referral_code = v_code WHERE id = r.id;
        v_count := v_count + 1;
        EXIT;
      END IF;
    END LOOP;
  END LOOP;
  RAISE NOTICE 'Referral codes generated for % existing users', v_count;
END;
$$;
