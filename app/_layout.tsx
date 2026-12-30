import Ionicons from "@expo/vector-icons/Ionicons";
import { Session } from "@supabase/supabase-js";
import { useFonts } from "expo-font";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import { Stack, usePathname, useRouter } from "expo-router";
import * as Updates from "expo-updates";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  View,
} from "react-native";
import { AuthProvider } from "../lib/AuthContext";
import { supabase } from "../lib/supabase";

/* 🔥 PUSH */
import { registerPush } from "../lib/registerPush";

import {
  enableBrowserNotifications,
} from "../lib/registerBrowserPush";

/* 🔥 SOUND */
import { playSound } from "../lib/playSound";

/* ================= FOREGROUND PUSH ================= */
Notifications.setNotificationHandler({
  handleNotification:
    async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,

      /* ✅ NEW REQUIRED */
      shouldShowBanner: true,
      shouldShowList: true,
    }),
});
export default function RootLayout() {
  const router = useRouter();

  // ==================================================
// 🎨 NASARA ICON FONT LOADING
// ==================================================

const [iconsLoaded, iconFontError] = useFonts(
  Ionicons.font
);

useEffect(() => {
  if (iconFontError) {
    console.error(
      "NASARA IONICONS FONT ERROR:",
      iconFontError
    );
  }
}, [iconFontError]);
  /* ================= 🌐 WEB NOTIFICATION SOUND ================= */

  const playWebNotificationSound = () => {
    if (Platform.OS !== "web") {
      return;
    }

    try {
      const audio = new window.Audio(
        "/assets/sounds/message.mp3"
      );

      audio.volume = 1.0;

      audio.currentTime = 0;

      audio.play().catch((error) => {
        console.log(
          "Web notification sound blocked:",
          error
        );
      });
    } catch (error) {
      console.log(
        "Web notification sound error:",
        error
      );
    }
  };

  /* ================= 🌐 UNLOCK WEB AUDIO ================= */

  useEffect(() => {
    if (Platform.OS !== "web") {
      return;
    }

    const unlockAudio = () => {
      try {
        const audio = new window.Audio(
          "/assets/sounds/message.mp3"
        );

        audio.volume = 0;

        const promise = audio.play();

        if (promise) {
          promise
            .then(() => {
              audio.pause();
              audio.currentTime = 0;
            })
            .catch(() => {});
        }
      } catch (error) {
        console.log(
          "Web audio unlock error:",
          error
        );
      }

      window.removeEventListener(
        "click",
        unlockAudio
      );

      window.removeEventListener(
        "touchstart",
        unlockAudio
      );

      window.removeEventListener(
        "keydown",
        unlockAudio
      );
    };

    window.addEventListener(
      "click",
      unlockAudio
    );

    window.addEventListener(
      "touchstart",
      unlockAudio
    );

    window.addEventListener(
      "keydown",
      unlockAudio
    );

    return () => {
      window.removeEventListener(
        "click",
        unlockAudio
      );

      window.removeEventListener(
        "touchstart",
        unlockAudio
      );

      window.removeEventListener(
        "keydown",
        unlockAudio
      );
    };
  }, []);

  const pathname =
    usePathname();

  const [
    session,
    setSession,
  ] = useState<Session | null>(
    null
  );

  const [ready, setReady] =
    useState(false);

  const [
    mounted,
    setMounted,
  ] = useState(false);

  /* ================= STEP 5: DEEP LINK HANDLER ================= */

  useEffect(() => {
    const handleDeepLink = (
      event: any
    ) => {
      const url = event.url;

      const parsed =
        Linking.parse(url);

      if (
        parsed.path ===
        "battle-room"
      ) {
        router.push(
          `/battle-room?id=${parsed.queryParams?.id}`
        );
      }

      if (
        parsed.path === "item"
      ) {
        router.push(
          `/item/${parsed.queryParams?.id}`
        );
      }
    };

    const subscription =
      Linking.addEventListener(
        "url",
        handleDeepLink
      );

    return () => {
      subscription.remove();
    };
  }, []);

  /* ================= PUSH CLICK HANDLE ================= */

  useEffect(() => {
    const subscription =
      Notifications.addNotificationResponseReceivedListener(
        (
          response
        ) => {
          const data =
            response
              .notification
              .request.content.data;

          if (
            data?.type ===
            "battle"
          ) {
            router.push(
              "/battle"
            );
          }

          if (
            data?.type ===
            "reel"
          ) {
            router.push(
              "/reels"
            );
          }

          if (
            data?.type ===
            "item"
          ) {
            router.push(
              "/browse"
            );
          }

          if (
            data?.type ===
            "chat"
          ) {
            router.push(
              "/chat"
            );
          }

          /* ===== ADMIN NOTIFICATION ===== */

if (
  data?.type === "admin_notification"
) {
  router.push("/(admin)/notifications");
  return;
}
          if (
  data?.type ===
  "food_order"
) {
  router.push({
    pathname:
      "/(restaurant-owner)/orders",
    params: {
      orderId:
        String(data?.id || ""),
    },
  });

  return;
}
        }
      );

    return () =>
      subscription.remove();
  }, []);

  /* ================= 🔥 GLOBAL REALTIME BROADCAST ================= */

  useEffect(() => {
    if (!session?.user?.id) return;

   // =====================================================
// GLOBAL ITEMS — WEB + NATIVE NOTIFICATIONS
// =====================================================

const itemsChannel = supabase
  .channel("global-items")
  .on(
    "postgres_changes",
    {
      event: "INSERT",
      schema: "public",
      table: "items_live",
    },
    async (payload) => {
      const item = payload.new as any;

      // Don't notify the person who posted the item.
      if (item.user_id === session.user.id) {
        return;
      }

      // Play the existing notification sounds.
      playSound("post");
      playWebNotificationSound();

      // -------------------------------------------------
      // WEB BROWSER SYSTEM NOTIFICATION
      // -------------------------------------------------
      if (Platform.OS === "web") {
        try {
          if (
            typeof window !== "undefined" &&
            "Notification" in window &&
            Notification.permission === "granted"
          ) {
            const registration =
              await navigator.serviceWorker.ready;

            await registration.showNotification(
              "🛒 New Item Posted",
              {
                body:
                  item.title ||
                  "A new item is available on Nasara.",
                icon: "/favicon.ico",
                badge: "/favicon.ico",
                tag: `nasara-item-${item.id}`,
                data: {
                  type: "item",
                  id: item.id,
                  url: `/item/${item.id}`,
                },
              }
            );
          }
        } catch (error) {
          console.error(
            "Browser system notification failed:",
            error
          );
        }

        return;
      }

      // -------------------------------------------------
      // EXISTING NATIVE NOTIFICATION — PRESERVED
      // -------------------------------------------------
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "🛒 New Item Posted",
          body:
            item.title ||
            "New item available",
          sound: "default",
          data: {
            type: "item",
            id: item.id,
          },
        },
        trigger: null,
      });
    }
  )
  .subscribe();

    /* ================= NOTIFICATIONS ================= */

    const notifChannel = supabase
      .channel("global-notifications")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
        },
        async (payload) => {
          const notif = payload.new as any;

          /* ONLY CURRENT USER */
          if (
            notif.user_id !==
            session.user.id
          ) {
            return;
          }
          /* ===== GENERAL NASARA ADMIN ALERTS ===== */

if (
  notif.data?.scope === "admin" ||
  notif.data?.url === "/admin/notifications" ||
  notif.type === "admin_notification"
) {
  playSound("message");

  playWebNotificationSound();

  // Browser system notifications are delivered
  // through browserPush.js and public/sw.js.
  // Do not show another notification here,
  // otherwise the browser may display duplicates.

  // Android and iOS notifications are delivered
  // through the existing Expo push system.
  // The foreground notification handler above
  // displays the incoming push notification.

  return;
}
          /* ===== FOOD ORDER ===== */

          if (
            notif.type ===
            "food_order"
          ) {
            /* 🔔 RESTAURANT ORDER SOUND */

            playSound("message");
            playWebNotificationSound();

            /* 📱 NATIVE NOTIFICATION ONLY */

            if (Platform.OS !== "web") {
              await Notifications.scheduleNotificationAsync({
                content: {
                  title:
                    notif.title ||
                    "🔔 New Restaurant Order",

                  body:
                    notif.body ||
                    "A new restaurant order has been received.",

                  sound: "default",

                  data: {
                    type: "food_order",
                    id: notif.ref_id,
                  },
                },

                trigger: null,
              });
            }

            return;
          }

          /* ===== MESSAGE ===== */

          if (
            notif.type ===
            "message"
          ) {
            playSound("message");
            playWebNotificationSound();

            if (Platform.OS !== "web") {
              await Notifications.scheduleNotificationAsync({
                content: {
                  title:
                    notif.title ||
                    "💬 New Message",

                  body:
                    notif.body ||
                    "Someone sent a message",

                  sound: "default",

                  data: {
                    type: "chat",
                  },
                },

                trigger: null,
              });
            }

            return;
          }

          /* ===== LIKE ===== */

          if (
            notif.type ===
            "like"
          ) {
            playSound("like");
            playWebNotificationSound();

            if (Platform.OS !== "web") {
              await Notifications.scheduleNotificationAsync({
                content: {
                  title:
                    notif.title ||
                    "❤️ New Like",

                  body:
                    notif.body ||
                    "Someone liked your post",

                  sound: "default",
                },

                trigger: null,
              });
            }

            return;
          }

          /* ===== REEL ===== */

          if (
            notif.type ===
            "reel"
          ) {
            playSound("post");
            playWebNotificationSound();

            if (Platform.OS !== "web") {
              await Notifications.scheduleNotificationAsync({
                content: {
                  title:
                    "🎬 New Reel",

                  body:
                    notif.body ||
                    "New reel uploaded",

                  sound: "default",

                  data: {
                    type: "reel",
                  },
                },

                trigger: null,
              });
            }

            return;
          }

          /* ===== BATTLE ===== */

          if (
            notif.type ===
            "battle"
          ) {
            playSound("post");
            playWebNotificationSound();

            if (Platform.OS !== "web") {
              await Notifications.scheduleNotificationAsync({
                content: {
                  title:
                    "⚔️ New Battle",

                  body:
                    notif.body ||
                    "New battle started",

                  sound: "default",

                  data: {
                    type: "battle",
                  },
                },

                trigger: null,
              });
            }

            return;
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(
        itemsChannel
      );

      supabase.removeChannel(
        notifChannel
      );
    };
  }, [session?.user?.id]);

  /* ==========================================
   🚀 NASARA AUTOMATIC EAS UPDATES
========================================== */

useEffect(() => {
  if (Platform.OS === "web") return;

  const checkForUpdates = async () => {
    try {
      if (__DEV__ || !Updates.isEnabled) return;
      console.log("🔍 Checking for Nasara updates...");

      const update = await Updates.checkForUpdateAsync();

      if (update.isAvailable) {
        console.log("📥 New Nasara update available.");

        await Updates.fetchUpdateAsync();

        console.log("✅ Update downloaded. Reloading Nasara...");

        await Updates.reloadAsync();
      } else {
        console.log("✅ Nasara is already up to date.");
      }
    } catch (error) {
      console.log("⚠️ EAS update check failed:", error);
    }
  };

  checkForUpdates();
}, []);
  /* ================= MOUNT ================= */

  useEffect(() => {
    setMounted(true);
  }, []);

  /* ================= LOAD SESSION ================= */

  useEffect(() => {
    const init =
      async () => {
        try {
          const {
            data,
            error,
          } =
            await supabase.auth.getSession();

          if (error) {
            console.log(
              "Session error:",
              error.message
            );

            await supabase.auth.signOut();

            setSession(null);
          } else {
            setSession(
              data.session
            );
          }
        } catch (err) {
          console.log(
            "Init error:",
            err
          );

          setSession(null);
        }

        setReady(true);
      };

    init();

    const {
      data: listener,
    } =
      supabase.auth.onAuthStateChange(
        async (
          event,
          session
        ) => {
          if (
            String(event) ===
            "TOKEN_REFRESH_FAILED"
          ) {
            await supabase.auth.signOut();

            setSession(null);

            return;
          }

          setSession(
            session
          );
        }
      );

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

 /* ================= 🔥 REGISTER NASARA PUSH ================= */

useEffect(() => {
  const setupPush = async () => {
    if (!session?.user?.id) return;

    try {
      // 🌐 WEB BROWSER PUSH
      if (Platform.OS === "web") {
        const result =
          await enableBrowserNotifications(
            session.user.id
          );

        if (result.success) {
          console.log(
            "✅ NASARA BROWSER PUSH REGISTERED"
          );
        } else {
          console.log(
            "⚠️ NASARA BROWSER PUSH:",
            result.message
          );
        }

        return;
      }

      // 📱 ANDROID + iOS EXPO PUSH
      await registerPush(session.user.id);

      console.log(
        "✅ NASARA NATIVE PUSH REGISTERED"
      );

    } catch (error) {
      console.log(
        "NASARA PUSH REGISTRATION ERROR:",
        error
      );
    }
  };

  setupPush();
}, [session?.user?.id]);

  /* ================= SAFE ROUTING ================= */

  useEffect(() => {
    if (
      !ready ||
      !mounted
    )
      return;

    const path =
      pathname || "";

    const isAdminRoute =
      path.startsWith(
        "/(admin)"
      );

    const isProtected =
      path.startsWith(
        "/(tabs)/sell"
      ) ||
      path.startsWith(
        "/(tabs)/profile"
      ) ||
      path.startsWith(
        "/verify-phone"
      ) ||
      isAdminRoute;

    const isAuthPage =
      path.startsWith(
        "/(auth)/login"
      ) ||
      path.startsWith(
        "/(auth)/signup"
      );

    const isAdmin =
      session?.user
        ?.user_metadata
        ?.role ===
      "admin";

    if (
      !session &&
      isProtected
    ) {
      if (
        !isAuthPage
      ) {
        router.replace(
          "/(auth)/login"
        );
      }

      return;
    }

    if (
      session &&
      isAuthPage
    ) {
      router.replace(
        "/(tabs)/browse"
      );

      return;
    }

    if (
      isAdminRoute &&
      !isAdmin
    ) {
      router.replace(
        "/(tabs)/browse"
      );

      return;
    }
  }, [
    pathname,
    session,
    ready,
    mounted,
  ]);

 /* ================= LOADING ================= */

// Wait for Ionicons font before rendering the app.
if (!iconsLoaded && !iconFontError) {
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#020617",
      }}
    >
      <ActivityIndicator
        size="large"
        color="#E8B84A"
      />
    </View>
  );
}

// Existing authentication loading.
if (!ready && Platform.OS !== "web") {
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#020617",
      }}
    >
      <ActivityIndicator
        size="large"
        color="#22c55e"
      />
    </View>
  );
}

  /* ================= NAV ================= */

  return (
    <AuthProvider>
      <Stack
        screenOptions={{
          headerShown: false,
        }}
      >
        <Stack.Screen name="index" />

        <Stack.Screen name="(tabs)" />

        <Stack.Screen name="(auth)/login" />

        <Stack.Screen name="(auth)/signup" />

        <Stack.Screen name="verify-phone" />

        <Stack.Screen name="(admin)" />

        <Stack.Screen name="item/[id]" />

        <Stack.Screen name="battle-room" />
      </Stack>
    </AuthProvider>
  );
}