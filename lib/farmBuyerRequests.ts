import { supabase } from "./supabase";

export type FarmBuyerRequest = {
  id: string;
  buyer_id: string;
  product_name: string;
  category: string;
  quantity: number;
  unit: string;
  region: string;
  district?: string | null;
  location?: string | null;
  budget_type: string;
  budget_min?: number | null;
  budget_max?: number | null;
  description?: string | null;
  required_by: string;
  status: string;
  created_at: string;
};

export async function openFarmBuyerRequestChat(
  request: FarmBuyerRequest,
  farmerId: string
): Promise<string> {
  if (!farmerId) {
    throw new Error("Your account could not be identified.");
  }

  if (farmerId === request.buyer_id) {
    throw new Error("You cannot chat with yourself.");
  }

  const db = supabase as any;

  let room: { id: string } | null = null;

  // First direction: farmer is buyer in chat room.
  const { data: firstRoom, error: firstError } = await db
    .from("chat_rooms")
    .select("id")
    .eq("buyer_id", farmerId)
    .eq("seller_id", request.buyer_id)
    .is("item_id", null)
    .maybeSingle();

  if (firstError) {
    console.log("Buyer request chat lookup:", firstError.message);
  }

  if (firstRoom) {
    room = firstRoom;
  } else {
    // Reverse direction.
    const { data: reverseRoom, error: reverseError } = await db
      .from("chat_rooms")
      .select("id")
      .eq("buyer_id", request.buyer_id)
      .eq("seller_id", farmerId)
      .is("item_id", null)
      .maybeSingle();

    if (reverseError) {
      console.log("Reverse buyer request chat:", reverseError.message);
    }

    if (reverseRoom) {
      room = reverseRoom;
    }
  }

  // Create a new room when necessary.
  if (!room) {
    const { data: newRoom, error: createError } = await db
      .from("chat_rooms")
      .insert({
        buyer_id: farmerId,
        seller_id: request.buyer_id,
      })
      .select("id")
      .single();

    if (createError) {
      throw createError;
    }

    room = newRoom;
  }

  if (!room?.id) {
    throw new Error("Could not find or create a chat room.");
  }

  const roomId = String(room.id);

  const openingMessage =
    `Hello, I saw your request for ${request.product_name} ` +
    `on Nasara Farms. I may be able to supply ` +
    `${Number(request.quantity).toLocaleString()} ${request.unit}. ` +
    `Can we discuss availability, quality and pricing?`;

  const { data: existingMessage, error: checkError } = await db
    .from("messages")
    .select("id")
    .eq("room_id", roomId)
    .eq("sender_id", farmerId)
    .eq("text", openingMessage)
    .limit(1)
    .maybeSingle();

  if (checkError) {
    console.log("Opening message check:", checkError.message);
  }

  if (!existingMessage) {
    const { error: sendError } = await db
      .from("messages")
      .insert({
        room_id: roomId,
        sender_id: farmerId,
        receiver_id: request.buyer_id,
        text: openingMessage,
      });

    if (sendError) {
      throw sendError;
    }
  }

  return roomId;
}

export async function getFarmRequestProfiles(userIds: string[]) {
  const ids = Array.from(new Set(userIds.filter(Boolean)));

  if (!ids.length) {
    return {};
  }

  const { data, error } = await (supabase as any)
    .from("profiles")
    .select("id, full_name, avatar_url")
    .in("id", ids);

  if (error) {
    console.log("Farm request profiles error:", error.message);
    return {};
  }

  const profiles: Record<string, any> = {};

  (data || []).forEach((profile: any) => {
    profiles[profile.id] = profile;
  });

  return profiles;
}

export function formatFarmRequestDate(value?: string | null) {
  if (!value) return "Not specified";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not specified";
  }

  return date.toLocaleDateString("en-GH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}