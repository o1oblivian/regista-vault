import { Tabs, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { AppTabBar } from '@/components/navigation/AppTabBar';
import { TabBarIcon } from '@/components/navigation/TabBarIcon';
import { useTheme } from '@/core/theme';
import { endVaultEditing } from '@/db/vaultSession';

export default function TabsLayout() {
  const colors = useTheme();
  // Back on the tabs means the Luxury item that was open has been left, so it is view only again.
  useFocusEffect(useCallback(() => endVaultEditing(), []));

  return (
    <Tabs
      tabBar={(props) => <AppTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Assets',
          tabBarIcon: ({ color }) => (
            <TabBarIcon name={{ ios: 'shippingbox', android: 'inventory_2' }} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="maintenance"
        options={{
          title: 'Maintenance',
          tabBarIcon: ({ color }) => (
            <TabBarIcon name={{ ios: 'wrench.and.screwdriver', android: 'build' }} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="vault"
        options={{
          title: 'Vault',
          tabBarIcon: ({ color }) => (
            <TabBarIcon name={{ ios: 'lock.shield', android: 'lock' }} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color }) => (
            <TabBarIcon name={{ ios: 'gearshape', android: 'settings' }} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
