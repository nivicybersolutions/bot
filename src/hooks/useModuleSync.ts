import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useQueryClient } from '@tanstack/react-query';

export const useModuleSync = () => {
  const queryClient = useQueryClient();

  useEffect(() => {
    // Subscribe to modules table changes
    const modulesChannel = supabase
      .channel('modules-changes')
      .on(
        'postgres_changes',
        {
          event: '*', // INSERT, UPDATE, DELETE
          schema: 'public',
          table: 'modules'
        },
        (payload) => {
          console.log('📡 MODULE SYNC:', payload);
          
          // Invalidate all module-related queries
          queryClient.invalidateQueries({ queryKey: ['modules'] });
          queryClient.invalidateQueries({ queryKey: ['api-management'] });
          queryClient.invalidateQueries({ queryKey: ['user-modules'] });
        }
      )
      .subscribe();

    // Subscribe to sub_modules table changes
    const subModulesChannel = supabase
      .channel('sub-modules-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sub_modules'
        },
        (payload) => {
          console.log('📡 SUBMODULE SYNC:', payload);
          
          queryClient.invalidateQueries({ queryKey: ['modules'] });
          queryClient.invalidateQueries({ queryKey: ['sub-modules'] });
          queryClient.invalidateQueries({ queryKey: ['api-management'] });
          queryClient.invalidateQueries({ queryKey: ['user-modules'] });
        }
      )
      .subscribe();

    // Subscribe to api_nodes table changes
    const apiNodesChannel = supabase
      .channel('api-nodes-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'api_nodes'
        },
        (payload) => {
          console.log('📡 API NODE SYNC:', payload);
          
          queryClient.invalidateQueries({ queryKey: ['api-nodes'] });
          queryClient.invalidateQueries({ queryKey: ['api-management'] });
        }
      )
      .subscribe();

    // Cleanup subscriptions
    return () => {
      supabase.removeChannel(modulesChannel);
      supabase.removeChannel(subModulesChannel);
      supabase.removeChannel(apiNodesChannel);
    };
  }, [queryClient]);
};
