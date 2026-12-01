/* ============================================================
   MISTER_CRUST — config.js
   Sirf yahan se client ki settings badlo. Koi aur file chherne
   ki zaroorat nahi. Supabase URL / Key yahan paste karo.
   ============================================================ */
window.MISTER_CRUST_CONFIG = {
  businessName: "Mister Crust",
  tagline: "Wood-Fired Crust • Fiery Flavour • Fresh From The Oven",
  description: "Hand-stretched pizzas, smoky grill platters aur artisan bread — roz fresh dough, real cheese aur slow-fire grill par.",
  currency: "Rs",
  currencySymbol: "Rs ",

  /* ---------- SUPABASE (yahan apna project daalo) ---------- */
  // Supabase Dashboard > Project Settings > API se copy karo
  supabaseUrl: "https://risxvgbkavmzgbzrctot.supabase.co",
  supabaseAnonKey: "sb_publishable_i6AdvNgjQnEr8lxV7mr_zQ_jc5IyB7I",

  /* ---------- WHATSAPP ORDERING ---------- */
  // 92 ke saath, bina + aur bina space: misal 923001234567
  whatsappNumber: "923001234567",
  whatsappMessageHeader: "Assalam-o-Alaikum Mister Crust! Mujhe order karna hai:",

  /* ---------- LOCATION & DELIVERY ---------- */
  address: "Main Bazaar Road, Gojra, Punjab, Pakistan",
  mapsLink: "https://maps.google.com/?q=Mister+Crust+Gojra",
  deliveryRadiusKm: 8,
  minOrder: 500,
  maxOrder: 20000,
  deliveryFee: 150,
  freeDeliveryAbove: 3000,

  /* ---------- HOURS ---------- */
  hours: {
    monday:    { open: "12:00", close: "23:00", closed: false },
    tuesday:   { open: "12:00", close: "23:00", closed: false },
    wednesday: { open: "12:00", close: "23:00", closed: false },
    thursday:  { open: "12:00", close: "23:00", closed: false },
    friday:    { open: "14:00", close: "23:30", closed: false },
    saturday:  { open: "12:00", close: "23:30", closed: false },
    sunday:    { open: "12:00", close: "23:30", closed: false }
  },

  /* ---------- IMAGES (same folder me) ---------- */
  logoImage: "logo.jpg",
  heroImage: "hero.jpg",
  menuCardImage: "hero.jpg",

  /* ---------- FALLBACK DATA (jab tak Supabase connect na ho) ---------- */
  fallback: {
    categories: [
      { id: "cat-pizza", title: "Wood-Fired Pizzas", slug: "pizza", sort_order: 1, is_active: true },
      { id: "cat-grill", title: "Smoky Grill", slug: "grill", sort_order: 2, is_active: true },
      { id: "cat-bakery", title: "Bakery & Bread", slug: "bakery", sort_order: 3, is_active: true },
      { id: "cat-dessert", title: "Desserts", slug: "dessert", sort_order: 4, is_active: true },
      { id: "cat-drinks", title: "Drinks", slug: "drinks", sort_order: 5, is_active: true }
    ],
    menu: [
      { id: "m1", title: "Pepperoni Blaze Pizza", description: "Double pepperoni, mozzarella, fiery chilli oil, fresh basil. Wood-fired crust.", price: 1499, category: "pizza", image_url: "https://images.unsplash.com/photo-1628840042765-356cda075bde?w=800&q=80&auto=format&fit=crop", is_active: true, tag: "Bestseller", sort_order: 1 },
      { id: "m2", title: "Chicken Tikka Crust Pizza", description: "Smoky tikka chunks, onion, capsicum, mint drizzle, cheese pull.", price: 1399, category: "pizza", image_url: "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=800&q=80&auto=format&fit=crop", is_active: true, tag: "Desi Favourite", sort_order: 2 },
      { id: "m3", title: "BBQ Blast Pizza", description: "BBQ chicken, smoky sauce, caramelised onion, extra mozzarella.", price: 1599, category: "pizza", image_url: "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=800&q=80&auto=format&fit=crop", is_active: true, tag: "New", sort_order: 3 },
      { id: "m4", title: "Smoky Grill Platter", description: "Malai boti, seekh kabab, lamb chops, grilled veggies, garlic sauce.", price: 2199, category: "grill", image_url: "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800&q=80&auto=format&fit=crop", is_active: true, tag: "For 2 Persons", sort_order: 4 },
      { id: "m5", title: "Chicken Malai Boti Skewers", description: "Creamy marinated boti, charcoal grill, lemon + mint chutney.", price: 1199, category: "grill", image_url: "https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=800&q=80&auto=format&fit=crop", is_active: true, tag: "", sort_order: 5 },
      { id: "m6", title: "Sourdough Artisan Bread", description: "48-hour fermented sourdough, crackling crust, soft centre.", price: 699, category: "bakery", image_url: "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800&q=80&auto=format&fit=crop", is_active: true, tag: "Fresh Daily", sort_order: 6 },
      { id: "m7", title: "Garlic Butter Naan Basket", description: "Tandoori naan, garlic butter, coriander. Grill ke saath best.", price: 499, category: "bakery", image_url: "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=800&q=80&auto=format&fit=crop", is_active: true, tag: "", sort_order: 7 },
      { id: "m8", title: "Choco Lava Crust", description: "Warm chocolate lava inside soft crust, vanilla scoop ke saath.", price: 799, category: "dessert", image_url: "https://images.unsplash.com/photo-1551024506-0bccd828d307?w=800&q=80&auto=format&fit=crop", is_active: true, tag: "Sweet End", sort_order: 8 },
      { id: "m9", title: "Mint Margarita", description: "Chilled mint, lemon, soda — grill ke saath perfect.", price: 349, category: "drinks", image_url: "https://images.unsplash.com/photo-1553787499-6f9133860278?w=800&q=80&auto=format&fit=crop", is_active: true, tag: "", sort_order: 9 }
    ],
    deals: [
      { id: "d1", title: "Family Crust Deal", description: "2 Large Pizzas + Grill Platter + 1.5L Drink. Family ke liye full feast.", price: 2999, old_price: 3899, image_url: "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=800&q=80&auto=format&fit=crop", is_active: true, badge: "Save Rs 900" },
      { id: "d2", title: "Duo Blaze Deal", description: "1 Medium Pizza + 2 Malai Boti Skewers + 2 Drinks.", price: 1899, old_price: 2399, image_url: "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=800&q=80&auto=format&fit=crop", is_active: true, badge: "Most Loved" },
      { id: "d3", title: "Grill + Pizza Combo", description: "Smoky Grill Platter + Small Pizza + Garlic Naan Basket.", price: 2599, old_price: 3199, image_url: "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800&q=80&auto=format&fit=crop", is_active: true, badge: "Limited" }
    ],
    updates: [
      { id: "u1", title: "New Wood-Fired Oven Live!", description: "Ab har pizza 450°C wood-fired oven me banta hai — zyada crisp crust, zyada smoky flavour.", image_url: "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=900&q=80&auto=format&fit=crop", video_url: "", created_at: "2026-11-28T12:00:00Z", is_active: true },
      { id: "u2", title: "Friday Family Night — 15% Off", description: "Har Friday ko Family Crust Deal par extra discount. Dine-in + Takeaway dono par.", image_url: "", video_url: "", created_at: "2026-11-25T12:00:00Z", is_active: true }
    ],
    reviews: [
      { id: "r1", title: "Ahmed R.", description: "Pepperoni Blaze best pizza hai Gojra me. Crust bilkul perfect, cheese full. Delivery bhi fast thi.", rating: 5, status: "approved", created_at: "2026-11-20T12:00:00Z" },
      { id: "r2", title: "Fatima K.", description: "Grill platter boht juicy tha, malai boti soft thi. Family ne boht enjoy kiya.", rating: 5, status: "approved", created_at: "2026-11-18T12:00:00Z" },
      { id: "r3", title: "Bilal S.", description: "Sourdough bread fresh aur crusty. Bakery items bhi try karein, worth it.", rating: 4, status: "approved", created_at: "2026-11-15T12:00:00Z" }
    ],
    menuCard: { image_url: "hero.jpg" }
  }
};
