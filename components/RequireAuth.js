import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { storage } from '../utils/WebUtils';
import { authFetch } from '../utils/authFetch';

// Wraps a screen so it never renders account content (not even briefly)
// unless the caller holds a live, backend-verified session. Several
// self-serve screens only read identity from route.params / the URL query
// string, so opening their URL directly (no login at all) rendered the
// screen in full. This calls the same /session/me endpoint LoginScreen uses
// to resume a session, and bounces to Login if there's no token, the token
// is invalid/expired/revoked, or the session's user_type isn't allowed here.
export default function RequireAuth(ScreenComponent, allowedUserTypes) {
  return function Guarded(props) {
    const { navigation } = props;
    const [verified, setVerified] = useState(false);

    useEffect(() => {
      let cancelled = false;

      const deny = () => {
        if (!cancelled) navigation.replace('Login');
      };

      (async () => {
        const token = await storage.getItem('authToken');
        if (!token) {
          deny();
          return;
        }
        try {
          const response = await authFetch('/session/me', {}, { onUnauthorized: () => {} });
          if (!response.ok) {
            deny();
            return;
          }
          const data = await response.json();
          if (allowedUserTypes && !allowedUserTypes.includes(data.user_type)) {
            deny();
            return;
          }
          if (!cancelled) setVerified(true);
        } catch (error) {
          console.error('RequireAuth: session verification failed:', error);
          deny();
        }
      })();

      return () => { cancelled = true; };
    }, [navigation]);

    if (!verified) {
      return (
        <View style={{ flex: 1, backgroundColor: '#1c1917', alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color="#d97706" size="large" />
        </View>
      );
    }
    return <ScreenComponent {...props} />;
  };
}
