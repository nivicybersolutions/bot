-- ============================================================
-- PATCH: Update referral code format to CCG/NCS + 5 chars = 8 total
-- Run this ONLY — everything else already exists
-- ============================================================

-- 1. Update the stored procedure
CREATE OR REPLACE FUNCTION generate_referral_code(p_user_id UUID)
RETURNS TEXT AS $$
DECLARE
  v_code TEXT;
  v_prefix TEXT;
  v_exists BOOLEAN;
  v_attempts INTEGER := 0;
BEGIN
  SELECT referral_code INTO v_code FROM profiles WHERE id = p_user_id;
  IF v_code IS NOT NULL THEN
    RETURN v_code;
  END IF;

  LOOP
    v_attempts := v_attempts + 1;
    IF v_attempts > 100 THEN
      RAISE EXCEPTION 'REFERRAL_CODE_GEN_FAILED';
    END IF;

    IF RANDOM() < 0.5 THEN v_prefix := 'CCG';
    ELSE v_prefix := 'NCS';
    END IF;

    v_code := v_prefix || UPPER(SUBSTRING(MD5(RANDOM()::TEXT || CLOCK_TIMESTAMP()::TEXT) FROM 1 FOR 5));

    SELECT EXISTS(SELECT 1 FROM profiles WHERE referral_code = v_code) INTO v_exists;
    IF NOT v_exists THEN
      UPDATE profiles SET referral_code = v_code WHERE id = p_user_id;
      RETURN v_code;
    END IF;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Clear old NIVI codes and regenerate with new format
DO $$
DECLARE
  r RECORD;
  v_code TEXT;
  v_prefix TEXT;
  v_exists BOOLEAN;
  v_count INTEGER := 0;
BEGIN
  -- Reset all existing codes so they get regenerated
  UPDATE profiles SET referral_code = NULL;

  FOR r IN SELECT id FROM profiles
  LOOP
    LOOP
      IF RANDOM() < 0.5 THEN v_prefix := 'CCG';
      ELSE v_prefix := 'NCS';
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
  RAISE NOTICE 'Regenerated referral codes for % users', v_count;
END;
$$;
