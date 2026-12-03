/**
 * Catálogo inicial de respaldo (idéntico a la semilla de Google Sheets).
 * Cubre ingredientes completos para postres y comidas clásicas:
 * - Tiramisú italiano
 * - Cheesecake de frutos rojos
 * - Brownies / Volcán de chocolate
 * - Pancakes americanos / Arroz con leche
 * - Pasta Carbonara / Lasaña boloñesa
 * - Tacos mexicanos con guacamole
 */
window.FALLBACK_PRODUCTS = [
  // Lácteos y Huevos
  {
    sku: "LAC-001",
    name: "Queso Mascarpone Italiano",
    category: "lacteos_huevos",
    categoryLabel: "Lácteos y Huevos",
    unit: "Pote 250g",
    price: 5.90,
    stock: 18,
    emoji: "🧀",
    description: "Queso cremoso tradicional italiano ideal para tiramisú y postres gourmet.",
    tags: "tiramisu postres queso crema italiano mascarpone"
  },
  {
    sku: "LAC-002",
    name: "Queso Crema Clásico",
    category: "lacteos_huevos",
    categoryLabel: "Lácteos y Huevos",
    unit: "Barra 225g",
    price: 3.40,
    stock: 25,
    emoji: "🧈",
    description: "Queso crema suave para cheesecake, frostings y salsas.",
    tags: "cheesecake postres frosting queso crema"
  },
  {
    sku: "LAC-003",
    name: "Huevos Camperos Frescos (Docena)",
    category: "lacteos_huevos",
    categoryLabel: "Lácteos y Huevos",
    unit: "12 unidades",
    price: 4.20,
    stock: 30,
    emoji: "🥚",
    description: "Huevos grandes grado A de gallinas libres, esenciales para repostería y pastas.",
    tags: "huevos tiramisu brownies cheesecake pancakes carbonara desayuno"
  },
  {
    sku: "LAC-004",
    name: "Mantequilla sin Sal",
    category: "lacteos_huevos",
    categoryLabel: "Lácteos y Huevos",
    unit: "Barra 200g",
    price: 3.10,
    stock: 22,
    emoji: "🧈",
    description: "Mantequilla pura de crema de leche sin sal añadida para repostería y cocina.",
    tags: "mantequilla brownies cheesecake pancakes galletas reposteria"
  },
  {
    sku: "LAC-005",
    name: "Crema de Leche para Batir (Nata 35%)",
    category: "lacteos_huevos",
    categoryLabel: "Lácteos y Huevos",
    unit: "Envase 500ml",
    price: 4.50,
    stock: 20,
    emoji: "🥛",
    description: "Crema de leche entera especial para montar chantilly, ganaches y cheesecake.",
    tags: "crema nata batir chantilly cheesecake tiramisu salsas"
  },
  {
    sku: "LAC-006",
    name: "Leche Entera Fresca",
    category: "lacteos_huevos",
    categoryLabel: "Lácteos y Huevos",
    unit: "Botella 1L",
    price: 1.85,
    stock: 40,
    emoji: "🥛",
    description: "Leche entera pasteurizada ideal para pancakes, bechamel y arroz con leche.",
    tags: "leche pancakes arroz con leche lasana desayuno"
  },
  {
    sku: "LAC-007",
    name: "Queso Parmesano Reggiano",
    category: "lacteos_huevos",
    categoryLabel: "Lácteos y Huevos",
    unit: "Cuña 200g",
    price: 6.80,
    stock: 15,
    emoji: "🧀",
    description: "Queso curado italiano de sabor intenso para carbonara, lasaña y pastas.",
    tags: "parmesano pecorino queso carbonara pasta lasana italiano"
  },
  {
    sku: "LAC-008",
    name: "Queso Mozzarella Rallado",
    category: "lacteos_huevos",
    categoryLabel: "Lácteos y Huevos",
    unit: "Bolsa 250g",
    price: 3.95,
    stock: 24,
    emoji: "🧀",
    description: "Mozzarella especial para gratinar lasañas, pizzas y quesadillas.",
    tags: "mozzarella queso gratinar lasana pizza tacos"
  },

  // Repostería
  {
    sku: "REP-001",
    name: "Bizcochos Savoiardi (Soletillas)",
    category: "reposteria",
    categoryLabel: "Repostería",
    unit: "Paquete 200g",
    price: 3.60,
    stock: 16,
    emoji: "🥖",
    description: "Bizcochos esponjosos italianos tipo vainilla/soletilla para armar tiramisú.",
    tags: "savoiardi vainillas soletillas bizcochos tiramisu postres"
  },
  {
    sku: "REP-002",
    name: "Cacao Puro en Polvo sin Azúcar",
    category: "reposteria",
    categoryLabel: "Repostería",
    unit: "Lata 200g",
    price: 4.75,
    stock: 19,
    emoji: "🍫",
    description: "Cacao alcalinizado 100% puro para espolvorear tiramisú y hornear brownies.",
    tags: "cacao chocolate polvo tiramisu brownies reposteria"
  },
  {
    sku: "REP-003",
    name: "Chocolate Negro 70% Repostería",
    category: "reposteria",
    categoryLabel: "Repostería",
    unit: "Tableta 200g",
    price: 4.90,
    stock: 25,
    emoji: "🍫",
    description: "Chocolate amargo de cobertura fácil de fundir para brownies, volcán y ganache.",
    tags: "chocolate negro cobertura brownies volcan postres"
  },
  {
    sku: "REP-004",
    name: "Harina de Trigo Todo Uso",
    category: "reposteria",
    categoryLabel: "Repostería",
    unit: "Paquete 1kg",
    price: 1.70,
    stock: 35,
    emoji: "🌾",
    description: "Harina de trigo refinada sin polvo de hornear para pasteles, brownies y masas.",
    tags: "harina trigo brownies pancakes pasteles bechamel"
  },
  {
    sku: "REP-005",
    name: "Azúcar Blanca Refinada",
    category: "reposteria",
    categoryLabel: "Repostería",
    unit: "Paquete 1kg",
    price: 1.60,
    stock: 40,
    emoji: "🧂",
    description: "Azúcar blanca de grano fino para merengues, cremas y postres.",
    tags: "azucar tiramisu brownies cheesecake pancakes arroz con leche"
  },
  {
    sku: "REP-006",
    name: "Extracto Natural de Vainilla",
    category: "reposteria",
    categoryLabel: "Repostería",
    unit: "Frasco 60ml",
    price: 5.20,
    stock: 14,
    emoji: "🌼",
    description: "Esencia pura de vainilla en vaina para realzar postres, cremas y batidos.",
    tags: "vainilla esencia extracto brownies cheesecake pancakes arroz con leche"
  },
  {
    sku: "REP-007",
    name: "Galletas María / Digestive Triturables",
    category: "reposteria",
    categoryLabel: "Repostería",
    unit: "Tubo 250g",
    price: 2.10,
    stock: 28,
    emoji: "🍪",
    description: "Galletas crujientes ideales para base de cheesecake y tartas frías.",
    tags: "galletas maria digestive base cheesecake tarta postres"
  },
  {
    sku: "REP-008",
    name: "Polvo de Hornear y Canela Molida (Pack)",
    category: "reposteria",
    categoryLabel: "Repostería",
    unit: "Dúo 100g",
    price: 2.80,
    stock: 20,
    emoji: "✨",
    description: "Impulsor químico para esponjar pancakes/bizcochos más canela aromática.",
    tags: "polvo hornear levadura canela pancakes arroz con leche bizcocho"
  },
  {
    sku: "REP-009",
    name: "Nueces Peladas en Mitades",
    category: "reposteria",
    categoryLabel: "Repostería",
    unit: "Bolsa 150g",
    price: 4.40,
    stock: 17,
    emoji: "🥜",
    description: "Nueces crujientes seleccionadas para brownies, ensaladas y repostería.",
    tags: "nueces frutos secos brownies postres"
  },

  // Bebidas y Café
  {
    sku: "CAF-001",
    name: "Café Molido Espresso Intenso",
    category: "bebidas_cafe",
    categoryLabel: "Bebidas y Café",
    unit: "Paquete 250g",
    price: 5.60,
    stock: 22,
    emoji: "☕",
    description: "Tueste oscuro 100% arábica ideal para preparar espresso y bañar tiramisú.",
    tags: "cafe espresso molido tiramisu desayuno"
  },

  // Frutas y Verduras
  {
    sku: "FRU-001",
    name: "Frutos Rojos Frescos (Fresas y Arándanos)",
    category: "frutas_verduras",
    categoryLabel: "Frutas y Verduras",
    unit: "Bandeja 300g",
    price: 4.80,
    stock: 16,
    emoji: "🍓",
    description: "Mezcla fresca de fresas y arándanos para coulis de cheesecake y pancakes.",
    tags: "fresas frutillas arandanos frutos rojos cheesecake pancakes postres"
  },
  {
    sku: "FRU-002",
    name: "Aguacate Hass Maduro (Pack x3)",
    category: "frutas_verduras",
    categoryLabel: "Frutas y Verduras",
    unit: "Bolsa 3 unidades",
    price: 4.30,
    stock: 20,
    emoji: "🥑",
    description: "Aguacates cremosos listos para guacamole, tacos y tostadas.",
    tags: "aguacate palta guacamole tacos mexicano"
  },
  {
    sku: "FRU-003",
    name: "Tomates, Cebolla Blanca, Cilantro y Limas (Kit Fresco)",
    category: "frutas_verduras",
    categoryLabel: "Frutas y Verduras",
    unit: "Bandeja 650g",
    price: 3.75,
    stock: 24,
    emoji: "🍅",
    description: "Vegetales frescos esenciales para pico de gallo, guacamole y sofritos.",
    tags: "tomate cebolla cilantro lima limon guacamole tacos sofrito lasana"
  },

  // Despensa y Pastas
  {
    sku: "PAS-001",
    name: "Spaghetti de Sémola Italiana Bronce",
    category: "despensa_pastas",
    categoryLabel: "Despensa y Pastas",
    unit: "Paquete 500g",
    price: 2.40,
    stock: 35,
    emoji: "🍝",
    description: "Pasta larga al bronce de cocción perfecta al dente para carbonara o boloñesa.",
    tags: "spaghetti espagueti pasta fideos carbonara italiano"
  },
  {
    sku: "PAS-002",
    name: "Láminas de Lasaña Precocidas",
    category: "despensa_pastas",
    categoryLabel: "Despensa y Pastas",
    unit: "Caja 250g",
    price: 2.95,
    stock: 18,
    emoji: "🍝",
    description: "Placas de pasta listas para hornear lasaña sin hervir previamente.",
    tags: "lasana placas pasta italiano horno"
  },
  {
    sku: "PAS-003",
    name: "Salsa Passata de Tomate Italiano",
    category: "despensa_pastas",
    categoryLabel: "Despensa y Pastas",
    unit: "Botella 680g",
    price: 3.20,
    stock: 26,
    emoji: "🥫",
    description: "Puré rústico de tomates madurados al sol para salsa boloñesa y lasaña.",
    tags: "tomate salsa passata lasana bolonesa pasta"
  },
  {
    sku: "PAS-004",
    name: "Tortillas de Maíz Artesanales (12 uds)",
    category: "despensa_pastas",
    categoryLabel: "Despensa y Pastas",
    unit: "Paquete 300g",
    price: 2.60,
    stock: 25,
    emoji: "🌮",
    description: "Tortillas suaves de maíz nixtamalizado ideales para tacos y quesadillas.",
    tags: "tortillas maiz tacos quesadillas mexicano"
  },
  {
    sku: "PAS-005",
    name: "Arroz Blanco Grano Corto Especial",
    category: "despensa_pastas",
    categoryLabel: "Despensa y Pastas",
    unit: "Paquete 1kg",
    price: 2.20,
    stock: 30,
    emoji: "🍚",
    description: "Arroz cremoso ideal para arroz con leche, guarniciones y risottos caseros.",
    tags: "arroz arroz con leche postres despensa"
  },

  // Carnes y Charcutería
  {
    sku: "CAR-001",
    name: "Panceta / Guanciale Curado en Dados",
    category: "carnes_charcuteria",
    categoryLabel: "Carnes y Charcutería",
    unit: "Bandeja 200g",
    price: 5.40,
    stock: 14,
    emoji: "🥓",
    description: "Panceta curada italiana cortada en bastones lista para dorar en pasta carbonara.",
    tags: "panceta guanciale tocino bacon carbonara pasta"
  },
  {
    sku: "CAR-002",
    name: "Carne Molida de Res Premium",
    category: "carnes_charcuteria",
    categoryLabel: "Carnes y Charcutería",
    unit: "Bandeja 500g",
    price: 6.50,
    stock: 18,
    emoji: "🥩",
    description: "Carne vacuna magra recién molida ideal para lasaña boloñesa y tacos.",
    tags: "carne molida picada res vacuno lasana bolonesa tacos"
  }
];
