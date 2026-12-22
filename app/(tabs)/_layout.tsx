import { Tabs } from "expo-router";
import { useEffect, useState } from "react";
import { Text } from "react-native";

import { supabase } from "../../lib/supabase";

export default function TabLayout() {
  const [unreadCount, setUnreadCount] = useState(0);

  /* ===================================================== */
  /* UNREAD NOTIFICATIONS */
  /* ===================================================== */

  useEffect(() => {
    let channel: any = null;

    const loadUnread = async () => {
      try {
        const { data: authData } =
          await supabase.auth.getUser();

        const user = authData?.user;

        if (!user) return;

        const { count, error } = await (supabase as any)
          .from("notifications")
          .select("*", {
            count: "exact",
            head: true,
          })
          .eq("user_id", user.id)
          .eq("read", false);

        if (!error) {
          setUnreadCount(count || 0);
        }

        /* REMOVE OLD CHANNEL */

        const oldChannels = supabase.getChannels();

        oldChannels.forEach((c: any) => {
          if (
            c.topic.includes(`notif-count-${user.id}`)
          ) {
            supabase.removeChannel(c);
          }
        });

        /* CREATE REALTIME CHANNEL */

        channel = supabase.channel(
          `notif-count-${user.id}`
        );

        channel.on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${user.id}`,
          },
          async () => {
            const { count, error } = await (supabase as any)
              .from("notifications")
              .select("*", {
                count: "exact",
                head: true,
              })
              .eq("user_id", user.id)
              .eq("read", false);

            if (!error) {
              setUnreadCount(count || 0);
            }
          }
        );

        channel.subscribe();
      } catch (err) {
        console.log("Unread error:", err);
      }
    };

    loadUnread();

    return () => {
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, []);

  /* ===================================================== */
  /* TAB SYMBOLS */
  /* ===================================================== */

  const tabSymbols: Record<string, string> = {
    browse: "⌂",
    sell: "＋",
    chat: "💬",
    profile: "⚙️",
    reels: "▶️",
    farm: "🌿",
  };

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,

        tabBarActiveTintColor: "#2563eb",
        tabBarInactiveTintColor: "#18792a",

        tabBarIcon: ({ color, size, focused }) => (
          <Text
            style={{
              color,
              fontSize:
                route.name === "chat" ||
                route.name === "farm"
                  ? size - 1
                  : size + 5,
              fontWeight: "900",
              textAlign: "center",
              lineHeight: size + 10,
              opacity: focused ? 1 : 0.85,
            }}
          >
            {tabSymbols[route.name] || "●"}
          </Text>
        ),
      })}
    >
      <Tabs.Screen
        name="browse"
        options={{ title: "Browse" }}
      />

      <Tabs.Screen
        name="sell"
        options={{ title: "Sell" }}
      />

      <Tabs.Screen
        name="chat"
        options={{ title: "Chat" }}
      />

      <Tabs.Screen
        name="profile"
        options={{ title: "Profile" }}
      />

      <Tabs.Screen
        name="reels"
        options={{ title: "Reels" }}
      />

      <Tabs.Screen
        name="farm"
        options={{ title: "Farm" }}
      />
    </Tabs>
  );
}