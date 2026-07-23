import React, { useCallback, useEffect, useState } from 'react';
import { View, TouchableOpacity, Text, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { storage } from '../utils/WebUtils';
import { authFetch, logout } from '../utils/authFetch';
import WebCompatibleAlert from './WebCompatibleAlert';

const IS_WEB = Platform.OS === 'web';

// Persistent Sign Out / Welcome controls shown top-right on every screen once
// a user is logged in (hidden on public/unauthenticated screens since there's
// no session to act on). Mounted once in App.js as a sibling of the
// Stack.Navigator so it survives navigation, rather than being added to each
// of the ~97 individual screens.
export default function GlobalTopBar({ navigationRef }) {
  const [loggedIn, setLoggedIn] = useState(false);

  const refreshAuth = useCallback(async () => {
    const token = await storage.getItem('authToken');
    setLoggedIn(!!token);
  }, []);

  useEffect(() => {
    refreshAuth();
    const unsubscribe = navigationRef.current?.addListener('state', refreshAuth);
    return () => unsubscribe && unsubscribe();
  }, [refreshAuth, navigationRef]);

  if (!loggedIn) return null;

  const goToWelcome = async () => {
    let dest = 'Welcome';
    let params;
    try {
      const response = await authFetch('/session/me', {}, { onUnauthorized: () => {} });
      if (response.ok) {
        const data = await response.json();
        dest = (data.user_type === 'parent' || data.user_type === 'student') ? 'StudentWelcome' : 'Welcome';
        params = {
          firstname: data.firstname,
          lastname: data.lastname,
          email: data.email,
          users_id: data.users_id,
          userType: data.user_type,
        };
      }
    } catch (e) {
      console.error('GlobalTopBar: failed to resolve welcome destination:', e);
    }
    navigationRef.current?.navigate(dest, params);
  };

  const handleSignOut = () => {
    WebCompatibleAlert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: () => logout({
          replace: (name) => navigationRef.current?.reset({ index: 0, routes: [{ name }] }),
        }),
      },
    ]);
  };

  return (
    <View style={s.bar}>
      <TouchableOpacity style={s.btn} onPress={goToWelcome}>
        <Ionicons name="home-outline" size={15} color="#cbd5e1" />
        <Text style={s.btnText}>Welcome</Text>
      </TouchableOpacity>
      <TouchableOpacity style={s.btn} onPress={handleSignOut}>
        <Ionicons name="log-out-outline" size={15} color="#fca5a5" />
        <Text style={[s.btnText, s.signOutText]}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

// A real, space-occupying strip (not an absolute overlay) so it pushes every
// screen's own content down by a fixed amount instead of floating on top of
// each screen's own header controls and overlapping them.
const s = StyleSheet.create({
  bar: {
    height: IS_WEB ? 32 : 44,
    backgroundColor: '#0f172a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: IS_WEB ? 12 : 16,
    gap: IS_WEB ? 18 : 6,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: IS_WEB ? 0 : 10,
    paddingHorizontal: IS_WEB ? 0 : 10,
  },
  btnText: {
    color: '#cbd5e1',
    fontSize: IS_WEB ? 12 : 13,
    fontWeight: '600',
  },
  signOutText: {
    color: '#fca5a5',
  },
});
