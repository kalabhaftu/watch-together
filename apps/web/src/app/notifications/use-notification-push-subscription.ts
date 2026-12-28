'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isNotificationPushSubscriptionRegistered,
  loadNotificationPushConfiguration,
  notificationPushSubscriptionPayload,
  NotificationPushRequestError,
  removeNotificationPushSubscription,
  saveNotificationPushSubscription,
} from './notification-push-client';

type PushState = 'checking' | 'unsupported' | 'not-configured' | 'not-enabled' | 'enabled' | 'denied' | 'busy' | 'error';

type PushConfiguration = Awaited<ReturnType<typeof loadNotificationPushConfiguration>>;

function decodeApplicationServerKey(value: string): ArrayBuffer {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const decoded = window.atob(padded);
  const buffer = new ArrayBuffer(decoded.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < decoded.length; index += 1) bytes[index] = decoded.charCodeAt(index);
  return buffer;
}

function subscriptionUsesKey(subscription: PushSubscription, key: string): boolean {
  const current = subscription.options.applicationServerKey;
  if (!current) return false;
  const expected = new Uint8Array(decodeApplicationServerKey(key));
  const actual = new Uint8Array(current);
  return actual.length === expected.length && actual.every((byte, index) => byte === expected[index]);
}

function supportMessage(): string | null {
  if (!window.isSecureContext) return 'Browser notifications require a secure HTTPS connection.';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return 'This browser does not support web push notifications.';
  }
  if (process.env.NODE_ENV !== 'production') {
    return 'Web push controls are available in the production app where the service worker is enabled.';
  }
  return null;
}

function errorText(error: unknown): string {
  if (error instanceof NotificationPushRequestError) return error.message;
  if (error instanceof DOMException && error.name === 'NotAllowedError') {
    return 'The browser blocked this notification request. Check the site permission in browser settings.';
  }
  return 'Browser notifications could not be updated. Try again.';
}

export function useNotificationPushSubscription() {
  const [state, setState] = useState<PushState>('checking');
  const [message, setMessage] = useState('');
  const [configuration, setConfiguration] = useState<PushConfiguration | null>(null);
  const [hasSubscription, setHasSubscription] = useState(false);
  const operationRef = useRef(false);

  const refresh = useCallback(async () => {
    setMessage('');
    const unsupportedReason = supportMessage();
    if (unsupportedReason) {
      setState('unsupported');
      setMessage(unsupportedReason);
      return;
    }

    setState('checking');
    try {
      const permission = Notification.permission;
      if (permission === 'denied') setState('denied');
      const registration = await navigator.serviceWorker.getRegistration() ?? await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
      const existing = await registration.pushManager.getSubscription();
      setHasSubscription(Boolean(existing));
      const nextConfiguration = await loadNotificationPushConfiguration();
      setConfiguration(nextConfiguration);
      if (!nextConfiguration.enabled || !nextConfiguration.applicationServerKey) {
        setState('not-configured');
        setMessage('Web push is not configured on the server yet.');
        return;
      }
      if (!existing) {
        setState(permission === 'denied' ? 'denied' : 'not-enabled');
        return;
      }
      if (!subscriptionUsesKey(existing, nextConfiguration.applicationServerKey)) {
        setState(permission === 'denied' ? 'denied' : 'not-enabled');
        setMessage('The browser subscription uses an older server key. Enable browser notifications again to refresh it.');
        return;
      }

      const registered = await isNotificationPushSubscriptionRegistered(existing.endpoint);
      if (permission === 'denied') {
        setState('denied');
        setMessage('Browser permission is blocked. You can still turn off browser notifications below.');
      } else if (permission !== 'granted') {
        setState('not-enabled');
        setMessage('Enable browser notifications to grant this browser permission and connect it to this account.');
      } else if (registered) {
        setState('enabled');
        setMessage('This browser is connected to your account for generic notification alerts.');
      } else {
        setState('not-enabled');
        setMessage('This browser has a subscription. Enable browser notifications to connect it to this account.');
      }
    } catch (error) {
      setState('error');
      setMessage(errorText(error));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const enable = useCallback(async () => {
    if (operationRef.current) return;
    operationRef.current = true;
    setState('busy');
    setMessage('');
    let subscription: PushSubscription | null = null;
    let registration: ServiceWorkerRegistration | null = null;
    let stored = false;
    try {
      const unsupportedReason = supportMessage();
      if (unsupportedReason) throw new Error(unsupportedReason);
      const nextConfiguration = configuration;
      if (!nextConfiguration) {
        setState('error');
        setMessage('Check the server notification configuration before enabling browser alerts.');
        return;
      }
      if (!nextConfiguration.enabled || !nextConfiguration.applicationServerKey) {
        setState('not-configured');
        setMessage('Web push is not configured on the server yet.');
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'not-enabled');
        setMessage(permission === 'denied'
          ? 'Browser notifications are blocked. Allow them in browser settings to enable alerts.'
          : 'Allow browser notifications to enable alerts.');
        return;
      }

      registration = await navigator.serviceWorker.getRegistration() ?? await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
      subscription = await registration.pushManager.getSubscription();
      if (subscription && !subscriptionUsesKey(subscription, nextConfiguration.applicationServerKey)) {
        try {
          await removeNotificationPushSubscription(subscription.endpoint);
        } catch {
          // A subscription may still belong to a previous account; unsubscribe locally and let the server prune it.
        }
        const removed = await subscription.unsubscribe();
        if (!removed && await registration.pushManager.getSubscription()) {
          throw new Error('The previous browser subscription could not be removed.');
        }
        subscription = null;
      }
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeApplicationServerKey(nextConfiguration.applicationServerKey),
        });
      }

      await saveNotificationPushSubscription(notificationPushSubscriptionPayload(subscription));
      stored = true;
      setHasSubscription(true);
      setState('enabled');
      setMessage('This browser is connected to your account for generic notification alerts.');
    } catch (error) {
      if (subscription && !stored) {
        try {
          await removeNotificationPushSubscription(subscription.endpoint);
        } catch {
          // The browser subscription is still removed below to prevent an unattached endpoint from receiving alerts.
        }
        try {
          await subscription.unsubscribe();
        } catch {
          // Keep the original error visible; a later refresh will report any remaining browser subscription.
        }
      }
      let remainingSubscription = Boolean(subscription && stored);
      try {
        remainingSubscription = Boolean(await registration?.pushManager.getSubscription());
      } catch {
        remainingSubscription ||= Boolean(subscription);
      }
      setHasSubscription(remainingSubscription);
      setState('error');
      setMessage(errorText(error));
    } finally {
      operationRef.current = false;
    }
  }, [configuration]);

  const disable = useCallback(async () => {
    if (operationRef.current) return;
    operationRef.current = true;
    setState('busy');
    setMessage('');
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = registration ? await registration.pushManager.getSubscription() : null;
      if (subscription) {
        await removeNotificationPushSubscription(subscription.endpoint);
        const removed = await subscription.unsubscribe();
        if (!removed && await registration?.pushManager.getSubscription()) {
          throw new Error('The browser could not remove this notification subscription.');
        }
      }
      setHasSubscription(false);
      setState('not-enabled');
      setMessage('Browser notifications are off for this account and device.');
    } catch (error) {
      setState('error');
      setMessage(errorText(error));
    } finally {
      operationRef.current = false;
    }
  }, []);

  return {
    state,
    message,
    hasSubscription,
    canEnable: state === 'not-enabled' && Boolean(configuration?.enabled && configuration.applicationServerKey),
    refresh,
    enable,
    disable,
  };
}
