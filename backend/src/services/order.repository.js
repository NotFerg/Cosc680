export function createOrderRepository(client) {
  async function findProfileByAuthUserId(userId) {
    const { data, error } = await client
      .from("profiles")
      .select("id, auth_user_id, role")
      .eq("auth_user_id", userId)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return data;
  }

  async function getVendor(vendorId) {
    const { data, error } = await client
      .from("vendors")
      .select("id, name, is_published")
      .eq("id", vendorId)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return data;
  }

  async function getVendorStatus(vendorId) {
    const { data, error } = await client
      .from("vendor_status")
      .select("vendor_id, status")
      .eq("vendor_id", vendorId)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return data;
  }

  // async function findOrderStatus(orderId, customerId) {
  //   const { data, error } = await client
  //     .from("pickup_orders")
  //     .select("id, status")
  //     .eq("id", orderId)
  //     .eq("customer_id", customerId)
  //     .maybeSingle();

  //   if (error) throw error;

  //   return data;
  // }

  async function getMenuItems(vendorId) {
    const { data, error } = await client
      .from("menu_items")
      .select("vendor_id, item_no, name, price_nzd, is_available")
      .eq("vendor_id", vendorId);

    if (error) {
      throw error;
    }

    return data;
  }

  async function persistOrder({ customerId, vendorId, items }) {
    const { data, error } = await client.rpc("create_pickup_order", {
      p_customer_id: customerId,
      p_vendor_id: vendorId,
      p_items: items.map((item) => ({
        item_no: item.itemNo,
        quantity: item.quantity,
        unit_price_nzd: item.unitPriceNzd,
      })),
    });

    if (error) {
      throw error;
    }

    return data;
  }

  async function findOrderDetails(orderId, customerId) {
    const { data, error } = await client
      .from("pickup_orders")
      .select(
        `
          id,
          status,
          vendor_name,
          pickup_address,
          estimated_pickup_at,
          created_at,
          preparing_at,
          ready_at,
          collected_at,
          order_items (
            quantity,
            unit_price_nzd
          )
        `,
      )
      .eq("id", orderId)
      .eq("customer_id", customerId)
      .maybeSingle();

    if (error) throw error;

    return data;
  }

  async function listCustomerOrders(customerId, limit) {
    const { data, error } = await client
      .from("pickup_orders")
      .select("id, status, vendor_name, created_at")
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) throw error;

    return data ?? [];
  }

  return {
    listCustomerOrders,
    findProfileByAuthUserId,
    getVendor,
    getVendorStatus,
    getMenuItems,
    persistOrder,
    findOrderDetails,
  };
}
