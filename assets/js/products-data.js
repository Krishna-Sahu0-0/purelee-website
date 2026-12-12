(function () {
  'use strict';

  var DEFAULT_SPECS = {
    stages: null,
    technology: null,
    tankCapacity: null,
    cabinetMaterial: null,
    maxInputTds: null,
    purificationRate: null,
    warranty: null,
    installation: null,
    powerConsumption: null
  };

  var DEFAULT_QUIZ_PROFILE = {
    waterSources: [],
    familySizes: [],
    priority: []
  };

  function createProduct(data) {
    var product = Object.assign({
      id: '',
      slug: '',
      sku: '',
      name: '',
      shortName: '',
      series: '',
      category: 'classic-ro',
      tag: '',
      badges: [],
      price: 0,
      mrp: 0,
      emiPerMonth: 0,
      rating: null,
      reviewCount: 0,
      inStock: true,
      isSmartIoT: false,
      hasCopperAlkaline: false,
      isBestseller: false,
      isFeatured: false,
      colorName: null,
      swatchHex: null,
      variantIds: [],
      images: {
        primary: '',
        gallery: [],
        alt: '',
        objectPosition: 'center center'
      },
      specs: {},
      highlights: [],
      shortDesc: '',
      description: '',
      quizProfile: {},
      visualAccent: 'linear-gradient(135deg, #F4F9FD 0%, #FFFFFF 100%)',
      visualIcon: null
    }, data);

    product.badges = (data.badges || []).slice();
    product.variantIds = (data.variantIds || []).slice();
    product.images = Object.assign({
      primary: '',
      gallery: [],
      alt: '',
      objectPosition: 'center center'
    }, data.images || {});
    product.images.gallery = (product.images.gallery || []).slice();
    product.specs = Object.assign({}, DEFAULT_SPECS, data.specs || {});
    product.highlights = (data.highlights || []).slice();
    product.quizProfile = Object.assign({}, DEFAULT_QUIZ_PROFILE, data.quizProfile || {});
    product.quizProfile.waterSources = product.quizProfile.waterSources.slice();
    product.quizProfile.familySizes = product.quizProfile.familySizes.slice();
    product.quizProfile.priority = product.quizProfile.priority.slice();

    return product;
  }

  var SIX_STAGE_FILTERS = [
    {
      stage: 1,
      id: 'pre-filter',
      name: 'Pre-Filter',
      ratedLifeLitres: 3500,
      ratedLifeLabel: '3,500 L',
      warningBehavior: 'Blinking warning LED, pump continues',
      pumpContinues: true,
      autoServiceLock: false,
      firmwareVersion: '2.2.0'
    },
    {
      stage: 2,
      id: 'sediment-filter',
      name: 'Sediment Filter',
      ratedLifeLitres: 6000,
      ratedLifeLabel: '6,000 L',
      warningBehavior: 'Blinking warning LED, pump continues',
      pumpContinues: true,
      autoServiceLock: false,
      firmwareVersion: '2.2.0'
    },
    {
      stage: 3,
      id: 'pre-carbon-filter',
      name: 'Pre-Carbon',
      ratedLifeLitres: 6000,
      ratedLifeLabel: '6,000 L',
      warningBehavior: 'Blinking warning LED, pump continues',
      pumpContinues: true,
      autoServiceLock: false,
      firmwareVersion: '2.2.0'
    },
    {
      stage: 4,
      id: 'post-carbon-filter',
      name: 'Post-Carbon',
      ratedLifeLitres: 6500,
      ratedLifeLabel: '6,500 L',
      warningBehavior: 'Blinking warning LED, pump continues',
      pumpContinues: true,
      autoServiceLock: false,
      firmwareVersion: '2.2.0'
    },
    {
      stage: 5,
      id: 'uf-membrane',
      name: 'UF Membrane',
      ratedLifeLitres: 6500,
      ratedLifeLabel: '6,500 L',
      warningBehavior: 'Blinking warning LED, pump continues',
      pumpContinues: true,
      autoServiceLock: false,
      firmwareVersion: '2.2.0'
    },
    {
      stage: 6,
      id: 'uv-filter',
      name: 'UV Filter',
      ratedLifeLitres: 7000,
      ratedLifeLabel: '7,000 L',
      warningBehavior: 'Solid LED + Auto Service Lock',
      pumpContinues: false,
      autoServiceLock: true,
      firmwareVersion: '2.2.0'
    }
  ];

  var SERIES_500_IDS = [
    'pl-501-mirror-black',
    'pl-502-premium-grey',
    'pl-503-winner-blue',
    'pl-504-candy-white-blue'
  ];

  function seriesSiblings(productId) {
    return SERIES_500_IDS.filter(function (id) {
      return id !== productId;
    });
  }

  var REPRESENTATIVE_LINEUP_IMAGE = {
    primary: 'assets/images/brand/lineup-500-series.png',
    gallery: [],
    alt: 'PureLee 500-Series purifier lineup shown as representative product imagery',
    objectPosition: 'center center'
  };

  var PRODUCTS = [
    createProduct({
      id: 'pl-501-mirror-black',
      slug: 'purelee-elegant-501-mirror-black',
      sku: 'PL-ELG-501-BLK',
      name: 'PureLee Elegant 501 (Mirror Black)',
      shortName: 'Elegant 501',
      series: '500-series',
      category: 'smart-ro',
      tag: 'Smart IoT',
      badges: ['Smart IoT', '6-Stage RO'],
      price: 13999,
      mrp: 17999,
      emiPerMonth: 1167,
      rating: null,
      reviewCount: 0,
      inStock: true,
      isSmartIoT: true,
      hasCopperAlkaline: false,
      isBestseller: false,
      isFeatured: true,
      colorName: 'Mirror Black',
      swatchHex: '#18181B',
      variantIds: seriesSiblings('pl-501-mirror-black'),
      images: Object.assign({}, REPRESENTATIVE_LINEUP_IMAGE, {
        alt: 'PureLee 500-Series lineup featuring the Mirror Black Elegant 501 purifier'
      }),
      visualAccent: 'linear-gradient(135deg, #18181B 0%, #475569 100%)',
      specs: {
        stages: 6,
        technology: 'RO + UV + UF + TDS Control + Smart IoT',
        tankCapacity: '9 Ltr',
        cabinetMaterial: 'Heavy ABS',
        warranty: '1 year',
        installation: 'Call to confirm installation availability'
      },
      highlights: [
        'Live 6-stage filter and TDS monitoring',
        '9 Ltr heavy ABS storage tank',
        'Mirror Black cabinet finish'
      ],
      shortDesc: 'Six-stage smart purification in a sleek Mirror Black finish.',
      description: 'PureLee Elegant 501 combines RO, UV, UF, TDS control and Smart IoT monitoring with a 9 Ltr Heavy ABS Tank. The Mirror Black finish is shown within the PureLee 500-Series lineup.',
      quizProfile: {
        waterSources: ['borewell', 'municipal', 'tanker', 'mixed'],
        familySizes: ['4-6', '6+'],
        priority: ['smart-iot']
      }
    }),
    createProduct({
      id: 'pl-502-premium-grey',
      slug: 'purelee-elegant-502-premium-grey',
      sku: 'PL-ELG-502-GRY',
      name: 'PureLee Elegant 502 (Premium Grey)',
      shortName: 'Elegant 502',
      series: '500-series',
      category: 'smart-ro',
      tag: 'Smart IoT',
      badges: ['Smart IoT', '6-Stage RO'],
      price: 14999,
      mrp: 18999,
      emiPerMonth: 1250,
      rating: null,
      reviewCount: 0,
      inStock: true,
      isSmartIoT: true,
      hasCopperAlkaline: false,
      isBestseller: false,
      isFeatured: false,
      colorName: 'Premium Grey',
      swatchHex: '#4B5563',
      variantIds: seriesSiblings('pl-502-premium-grey'),
      images: Object.assign({}, REPRESENTATIVE_LINEUP_IMAGE, {
        alt: 'PureLee 500-Series lineup featuring the Premium Grey Elegant 502 purifier'
      }),
      visualAccent: 'linear-gradient(135deg, #4B5563 0%, #CBD5E1 100%)',
      specs: {
        stages: 6,
        technology: 'RO + UV + UF + TDS Control + Smart IoT',
        tankCapacity: '9 Ltr',
        cabinetMaterial: 'Heavy ABS',
        warranty: '1 year',
        installation: 'Call to confirm installation availability'
      },
      highlights: [
        'Live 6-stage filter and TDS monitoring',
        '9 Ltr heavy ABS storage tank',
        'Premium Grey cabinet finish'
      ],
      shortDesc: 'Connected six-stage purification with a refined Premium Grey finish.',
      description: 'PureLee Elegant 502 pairs RO, UV, UF and TDS control with Smart IoT monitoring and a 9 Ltr Heavy ABS Tank. Its Premium Grey color is part of the 500-Series lineup.',
      quizProfile: {
        waterSources: ['borewell', 'municipal', 'tanker', 'mixed'],
        familySizes: ['4-6', '6+'],
        priority: ['smart-iot']
      }
    }),
    createProduct({
      id: 'pl-503-winner-blue',
      slug: 'purelee-elegant-503-winner-blue',
      sku: 'PL-ELG-503-WBL',
      name: 'PureLee Elegant 503 (Winner Blue)',
      shortName: 'Elegant 503',
      series: '500-series',
      category: 'smart-ro',
      tag: 'Flagship Studio Model',
      badges: ['Flagship', 'Smart IoT', '6-Stage RO'],
      price: 16499,
      mrp: 19999,
      emiPerMonth: 1375,
      rating: null,
      reviewCount: 0,
      inStock: true,
      isSmartIoT: true,
      hasCopperAlkaline: false,
      isBestseller: false,
      isFeatured: true,
      colorName: 'Winner Blue',
      swatchHex: '#60B6E5',
      variantIds: seriesSiblings('pl-503-winner-blue'),
      images: {
        primary: 'assets/images/brand/product-winner-blue-503.png',
        gallery: ['assets/images/brand/lineup-500-series.png'],
        alt: 'PureLee Elegant 503 Winner Blue Smart RO purifier',
        objectPosition: 'center center'
      },
      visualAccent: 'linear-gradient(135deg, #60B6E5 0%, #E0F5FE 100%)',
      specs: {
        stages: 6,
        technology: 'RO + UV + UF + TDS Control + Smart IoT',
        tankCapacity: '9 Ltr',
        cabinetMaterial: 'Heavy ABS',
        warranty: '1 year',
        installation: 'Call to confirm installation availability'
      },
      highlights: [
        'Flagship Studio Model in Winner Blue',
        'Live 6-stage filter and TDS monitoring',
        '9 Ltr heavy ABS storage tank'
      ],
      shortDesc: 'Flagship Studio styling with connected six-stage water purification.',
      description: 'PureLee Elegant 503 is the Winner Blue Flagship Studio Model. It combines RO, UV, UF, TDS control and Smart IoT monitoring with a 9 Ltr Heavy ABS Tank.',
      quizProfile: {
        waterSources: ['borewell', 'municipal', 'tanker', 'mixed'],
        familySizes: ['4-6', '6+'],
        priority: ['smart-iot']
      }
    }),
    createProduct({
      id: 'pl-504-candy-white-blue',
      slug: 'purelee-elegant-504-candy-white-blue',
      sku: 'PL-ELG-504-CWB',
      name: 'PureLee Elegant 504 (Candy White Blue)',
      shortName: 'Elegant 504',
      series: '500-series',
      category: 'smart-ro',
      tag: 'Smart IoT',
      badges: ['Smart IoT', '6-Stage RO'],
      price: 14499,
      mrp: 18499,
      emiPerMonth: 1208,
      rating: null,
      reviewCount: 0,
      inStock: true,
      isSmartIoT: true,
      hasCopperAlkaline: false,
      isBestseller: false,
      isFeatured: false,
      colorName: 'Candy White Blue',
      swatchHex: '#F1F5F9',
      variantIds: seriesSiblings('pl-504-candy-white-blue'),
      images: Object.assign({}, REPRESENTATIVE_LINEUP_IMAGE, {
        alt: 'PureLee 500-Series lineup featuring the Candy White Blue Elegant 504 purifier'
      }),
      visualAccent: 'linear-gradient(135deg, #F1F5F9 0%, #BFDBFE 100%)',
      specs: {
        stages: 6,
        technology: 'RO + UV + UF + TDS Control + Smart IoT',
        tankCapacity: '9 Ltr',
        cabinetMaterial: 'Heavy ABS',
        warranty: '1 year',
        installation: 'Call to confirm installation availability'
      },
      highlights: [
        'Live 6-stage filter and TDS monitoring',
        '9 Ltr heavy ABS storage tank',
        'Candy White Blue cabinet finish'
      ],
      shortDesc: 'Smart six-stage RO purification in a bright two-tone finish.',
      description: 'PureLee Elegant 504 combines RO, UV, UF, TDS control and Smart IoT monitoring with a 9 Ltr Heavy ABS Tank in Candy White Blue.',
      quizProfile: {
        waterSources: ['borewell', 'municipal', 'tanker', 'mixed'],
        familySizes: ['4-6', '6+'],
        priority: ['smart-iot']
      }
    }),
    createProduct({
      id: 'pl-aqua-4070-copper',
      slug: 'purelee-aqua-4070-copper-zinc-alkaline',
      sku: 'PL-AQ-4070-COP',
      name: 'PureLee Aqua 4070 (3-in-1 Copper + Zinc + Alkaline)',
      shortName: 'Aqua 4070 Copper',
      series: 'aqua-4070',
      category: 'copper-alkaline',
      tag: '3-in-1 Copper Alkaline',
      badges: ['Smart IoT', 'Copper + Zinc + Alkaline', 'Flagship'],
      price: 16499,
      mrp: 21999,
      emiPerMonth: 1375,
      rating: null,
      reviewCount: 0,
      inStock: true,
      isSmartIoT: true,
      hasCopperAlkaline: true,
      isBestseller: false,
      isFeatured: true,
      colorName: 'Titanium Champagne Grey',
      swatchHex: '#8C8275',
      variantIds: [],
      images: {
        primary: 'assets/images/brand/product-copper-grey-4070.png',
        gallery: ['assets/images/brand/hero-lifestyle-aqua4070.png'],
        alt: 'PureLee Aqua 4070 3-in-1 Copper Smart Water Purifier in Titanium Champagne Grey',
        objectPosition: 'center center'
      },
      visualAccent: 'linear-gradient(135deg, #8C8275 0%, #FEF3C7 100%)',
      specs: {
        stages: 6,
        technology: 'Smart IoT RO + UV + UF + 3-in-1 Copper/Zinc/Alkaline',
        tankCapacity: '9 Ltr',
        cabinetMaterial: 'Titanium Champagne Grey finish',
        warranty: '1 year',
        installation: 'Call to confirm installation availability'
      },
      highlights: [
        '3-in-1 Copper, Zinc and Alkaline mineral care',
        'Live cloud TDS and individual filter tracking',
        'Six-stage RO + UV + UF purification'
      ],
      shortDesc: 'Connected six-stage purification with 3-in-1 Copper, Zinc and Alkaline.',
      description: 'PureLee Aqua 4070 pairs Smart IoT RO, UV and UF purification with 3-in-1 Copper, Zinc and Alkaline mineral care. It includes a 9 Ltr tank and a Titanium Champagne Grey finish.',
      quizProfile: {
        waterSources: ['borewell', 'municipal', 'tanker', 'mixed'],
        familySizes: ['4-6', '6+'],
        priority: ['smart-iot', 'copper-health']
      }
    }),
    createProduct({
      id: 'pl-aqua-edge-7',
      slug: 'purelee-aqua-edge-7',
      sku: 'PL-AE-7',
      name: 'PureLee Aqua Edge 7',
      shortName: 'Aqua Edge 7',
      series: 'aqua-edge',
      category: 'classic-ro',
      tag: 'Classic RO',
      badges: ['RO + UV + UF', 'Bio Mineral Cartridge'],
      price: 10499,
      mrp: 13999,
      emiPerMonth: 875,
      rating: null,
      reviewCount: 0,
      inStock: true,
      isSmartIoT: false,
      hasCopperAlkaline: false,
      isBestseller: true,
      isFeatured: true,
      colorName: null,
      swatchHex: null,
      variantIds: [],
      images: Object.assign({}, REPRESENTATIVE_LINEUP_IMAGE, {
        alt: 'PureLee 500-Series lineup shown as representative artwork for the Aqua Edge 7'
      }),
      visualAccent: 'linear-gradient(135deg, #DBEAFE 0%, #F4F9FD 100%)',
      specs: {
        technology: 'RO + UV + UF + TDS Control + AAA Bio Mineral Cartridge',
        warranty: '1 year',
        installation: 'Call to confirm installation availability'
      },
      highlights: [
        'RO + UV + UF purification with TDS control',
        'AAA Bio Mineral Cartridge',
        'Local installation and service support'
      ],
      shortDesc: 'Classic RO purification with TDS control and an AAA Bio Mineral Cartridge.',
      description: 'PureLee Aqua Edge 7 is listed among the existing popular products. Its listed treatment features are RO, UV, UF, TDS control and an AAA Bio Mineral Cartridge.',
      quizProfile: {
        waterSources: ['borewell', 'municipal', 'tanker', 'mixed'],
        familySizes: ['1-3', '4-6'],
        priority: ['budget']
      }
    }),
    createProduct({
      id: 'pl-aqua-natural-grand',
      slug: 'purelee-aqua-natural-grand',
      sku: 'PL-ANG',
      name: 'PureLee Aqua Natural Grand',
      shortName: 'Aqua Natural Grand',
      series: 'aqua-natural-grand',
      category: 'classic-ro',
      tag: 'Natural Minerals',
      badges: ['RO + UV + UF', 'Natural Minerals'],
      price: 12499,
      mrp: 16999,
      emiPerMonth: 1042,
      rating: null,
      reviewCount: 0,
      inStock: true,
      isSmartIoT: false,
      hasCopperAlkaline: false,
      isBestseller: true,
      isFeatured: true,
      colorName: null,
      swatchHex: null,
      variantIds: [],
      images: Object.assign({}, REPRESENTATIVE_LINEUP_IMAGE, {
        alt: 'PureLee 500-Series lineup shown as representative artwork for the Aqua Natural Grand'
      }),
      visualAccent: 'linear-gradient(135deg, #DCFCE7 0%, #F4F9FD 100%)',
      specs: {
        technology: 'RO + UV + UF + TDS Control + Natural Minerals',
        warranty: '1 year',
        installation: 'Call to confirm installation availability'
      },
      highlights: [
        'RO + UV + UF purification with TDS control',
        'Natural mineral enrichment',
        'Local installation and service support'
      ],
      shortDesc: 'RO purification with TDS control and natural mineral enrichment.',
      description: 'PureLee Aqua Natural Grand is listed among the existing popular products. Its listed features are RO, UV, UF, TDS control and natural minerals.',
      quizProfile: {
        waterSources: ['borewell', 'municipal', 'tanker', 'mixed'],
        familySizes: ['1-3', '4-6'],
        priority: ['budget']
      }
    }),
    createProduct({
      id: 'pl-aqua-alfa',
      slug: 'purelee-aqua-alfa',
      sku: 'PL-AA',
      name: 'PureLee Aqua Alfa',
      shortName: 'Aqua Alfa',
      series: 'aqua-alfa',
      category: 'classic-ro',
      tag: 'Classic RO',
      badges: ['RO + UV + UF', 'AAA Mineral Cartridge'],
      price: 8999,
      mrp: 11999,
      emiPerMonth: 750,
      rating: null,
      reviewCount: 0,
      inStock: true,
      isSmartIoT: false,
      hasCopperAlkaline: false,
      isBestseller: true,
      isFeatured: true,
      colorName: null,
      swatchHex: null,
      variantIds: [],
      images: Object.assign({}, REPRESENTATIVE_LINEUP_IMAGE, {
        alt: 'PureLee 500-Series lineup shown as representative artwork for the Aqua Alfa'
      }),
      visualAccent: 'linear-gradient(135deg, #E0F5FE 0%, #F4F9FD 100%)',
      specs: {
        technology: 'RO + UV + UF + TDS Control + AAA Mineral Cartridge',
        warranty: '1 year',
        installation: 'Call to confirm installation availability'
      },
      highlights: [
        'RO + UV + UF purification with TDS control',
        'AAA Mineral Cartridge',
        'Local installation and service support'
      ],
      shortDesc: 'Classic RO purification with TDS control and an AAA Mineral Cartridge.',
      description: 'PureLee Aqua Alfa is listed among the existing popular products. Its listed features are RO, UV, UF, TDS control and an AAA Mineral Cartridge.',
      quizProfile: {
        waterSources: ['borewell', 'municipal', 'tanker', 'mixed'],
        familySizes: ['1-3', '4-6'],
        priority: ['budget']
      }
    }),
    createProduct({
      id: 'pl-uv-uf-purifier',
      slug: 'purelee-uv-uf-water-purifier',
      sku: 'PL-UV-UF',
      name: 'PureLee UV + UF Water Purifier',
      shortName: 'UV + UF Purifier',
      series: 'uv',
      category: 'uv',
      tag: 'UV + UF',
      badges: ['UV Disinfection', 'No RO'],
      price: 8999,
      mrp: 10999,
      emiPerMonth: 750,
      rating: null,
      reviewCount: 0,
      inStock: true,
      isSmartIoT: false,
      hasCopperAlkaline: false,
      isBestseller: false,
      isFeatured: false,
      colorName: null,
      swatchHex: null,
      variantIds: [],
      images: Object.assign({}, REPRESENTATIVE_LINEUP_IMAGE, {
        alt: 'PureLee 500-Series lineup shown as representative PureLee purifier artwork'
      }),
      visualAccent: 'linear-gradient(135deg, #BAE6FD 0%, #E0F5FE 100%)',
      visualIcon: 'sun',
      specs: {
        technology: 'UV + UF disinfection',
        warranty: null,
        installation: 'Contact local support for installation details'
      },
      highlights: [
        'UV and UF membrane disinfection',
        'Designed to preserve water taste and odour',
        'Local installation and service support'
      ],
      shortDesc: 'UV + UF water disinfection for homes that do not require RO treatment.',
      description: 'The existing site describes PureLee UV Water Purifiers with UV and UF membranes for disinfection without altering water taste and odour. No specific UV model name or rated capacity is listed.',
      quizProfile: {
        waterSources: ['municipal', 'mixed'],
        familySizes: ['1-3', '4-6'],
        priority: ['budget']
      }
    }),
    createProduct({
      id: 'pl-commercial-ro-plant',
      slug: 'purelee-commercial-ro-plant',
      sku: 'PL-COM-RO',
      name: 'PureLee Commercial RO Plant',
      shortName: 'Commercial RO Plant',
      series: 'commercial-ro',
      category: 'commercial',
      tag: 'Commercial RO',
      badges: ['Commercial', 'Site Configured'],
      price: 22500,
      mrp: 29900,
      emiPerMonth: 1875,
      rating: null,
      reviewCount: 0,
      inStock: true,
      isSmartIoT: false,
      hasCopperAlkaline: false,
      isBestseller: false,
      isFeatured: false,
      colorName: null,
      swatchHex: null,
      variantIds: [],
      images: Object.assign({}, REPRESENTATIVE_LINEUP_IMAGE, {
        alt: 'PureLee purifier lineup shown as representative artwork for commercial RO inquiries'
      }),
      visualAccent: 'linear-gradient(135deg, #DBEAFE 0%, #E2E8F0 100%)',
      visualIcon: 'factory',
      specs: {
        technology: 'Commercial reverse osmosis; configuration depends on site requirements',
        purificationRate: null,
        warranty: null,
        installation: 'Site assessment required'
      },
      highlights: [
        'Commercial RO plant configuration',
        'Capacity and treatment design selected for site requirements',
        'Consultation available through local support'
      ],
      shortDesc: 'Commercial RO plant inquiries for site-specific water treatment needs.',
      description: 'The existing site lists a Commercial RO Plant service without naming a model or capacity. This catalog entry keeps the offering generic until a rated capacity and configuration are confirmed.',
      quizProfile: {
        waterSources: ['borewell', 'tanker', 'mixed'],
        familySizes: ['6+'],
        priority: ['commercial']
      }
    })
  ];

  var SPARE_DEFINITIONS = [
    {
      id: 'pl-spare-pre-filter-candle',
      slug: 'purelee-pre-filter-candle',
      sku: 'PL-FLT-PRE',
      name: 'Pre-Filter Candle',
      shortName: 'Pre-Filter Candle',
      filterId: 'pre-filter',
      stage: 1,
      price: 349,
      mrp: 499,
      visualIcon: 'filter',
      accent: 'linear-gradient(135deg, #DBEAFE 0%, #E0F5FE 100%)'
    },
    {
      id: 'pl-spare-sediment-filter',
      slug: 'purelee-sediment-filter',
      sku: 'PL-FLT-SED',
      name: 'Sediment Filter',
      shortName: 'Sediment Filter',
      filterId: 'sediment-filter',
      stage: 2,
      price: 399,
      mrp: 599,
      visualIcon: 'layers',
      accent: 'linear-gradient(135deg, #E0F5FE 0%, #F1F5F9 100%)'
    },
    {
      id: 'pl-spare-pre-carbon-filter',
      slug: 'purelee-pre-carbon-filter',
      sku: 'PL-FLT-PC',
      name: 'Pre-Carbon Filter',
      shortName: 'Pre-Carbon',
      filterId: 'pre-carbon-filter',
      stage: 3,
      price: 499,
      mrp: 699,
      visualIcon: 'circle-dot',
      accent: 'linear-gradient(135deg, #DCFCE7 0%, #E0F5FE 100%)'
    },
    {
      id: 'pl-spare-post-carbon-filter',
      slug: 'purelee-post-carbon-filter',
      sku: 'PL-FLT-POSTC',
      name: 'Post-Carbon Filter',
      shortName: 'Post-Carbon',
      filterId: 'post-carbon-filter',
      stage: 4,
      price: 699,
      mrp: 999,
      visualIcon: 'circle-dot',
      accent: 'linear-gradient(135deg, #FEF3C7 0%, #F4F9FD 100%)'
    },
    {
      id: 'pl-spare-uf-membrane',
      slug: 'purelee-uf-membrane',
      sku: 'PL-FLT-UF',
      name: 'UF Membrane',
      shortName: 'UF Membrane',
      filterId: 'uf-membrane',
      stage: 5,
      price: 1199,
      mrp: 1699,
      visualIcon: 'waves',
      accent: 'linear-gradient(135deg, #CFFAFE 0%, #E0F5FE 100%)'
    },
    {
      id: 'pl-spare-uv-filter-lamp',
      slug: 'purelee-uv-filter-lamp-assembly',
      sku: 'PL-FLT-UV',
      name: 'UV Filter / Lamp Assembly',
      shortName: 'UV Lamp Assembly',
      filterId: 'uv-filter',
      stage: 6,
      price: 1799,
      mrp: 2299,
      visualIcon: 'sun',
      accent: 'linear-gradient(135deg, #FEF3C7 0%, #DBEAFE 100%)'
    }
  ];

  var SPARE_PRODUCTS = SPARE_DEFINITIONS.map(function (spare) {
    var filter = SIX_STAGE_FILTERS.filter(function (stage) {
      return stage.id === spare.filterId;
    })[0];

    return createProduct({
      id: spare.id,
      slug: spare.slug,
      sku: spare.sku,
      name: spare.name,
      shortName: spare.shortName,
      series: 'six-stage-filters',
      category: 'spares',
      tag: 'Replacement Filter',
      badges: ['Stage ' + spare.stage, filter.ratedLifeLabel],
      price: spare.price,
      mrp: spare.mrp,
      emiPerMonth: 0,
      rating: null,
      reviewCount: 0,
      inStock: true,
      isSmartIoT: false,
      hasCopperAlkaline: false,
      isBestseller: false,
      isFeatured: false,
      colorName: null,
      swatchHex: null,
      variantIds: [],
      images: {
        primary: 'assets/images/brand/lineup-500-series.png',
        gallery: [],
        alt: 'PureLee purifier lineup shown as representative artwork; use the filter icon for this replacement part',
        objectPosition: 'center center'
      },
      visualAccent: spare.accent,
      visualIcon: spare.visualIcon,
      specs: {
        technology: filter.name + ' replacement component',
        filterStage: filter.stage,
        ratedLifeLitres: filter.ratedLifeLitres,
        ratedLifeLabel: filter.ratedLifeLabel,
        warningBehavior: filter.warningBehavior,
        pumpContinues: filter.pumpContinues,
        autoServiceLock: filter.autoServiceLock,
        firmwareVersion: filter.firmwareVersion
      },
      highlights: [
        'Rated life: ' + filter.ratedLifeLabel,
        filter.warningBehavior,
        'Replacement for stage ' + filter.stage + ' of the 6-stage system'
      ],
      shortDesc: filter.name + ' for PureLee 6-stage purifier servicing.',
      description: spare.name + ' replacement part with a rated life of ' + filter.ratedLifeLabel + '. The Smart Purifier v2.2.0 lifecycle indicator is ' + filter.warningBehavior + '.',
      quizProfile: {
        waterSources: ['borewell', 'municipal', 'tanker', 'mixed'],
        familySizes: ['1-3', '4-6', '6+'],
        priority: []
      }
    });
  });

  var SERVICE_KIT_FILTER_NAMES = SIX_STAGE_FILTERS.map(function (filter) {
    return filter.name;
  });

  var SERVICE_KIT = createProduct({
    id: 'pl-spare-6-stage-annual-kit',
    slug: 'purelee-complete-6-stage-annual-service-kit',
    sku: 'PL-FLT-KIT-6',
    name: 'Complete 6-Stage Annual Service Kit',
    shortName: '6-Stage Service Kit',
    series: 'six-stage-filters',
    category: 'spares',
    tag: 'Annual Service Kit',
    badges: ['6-Stage Bundle', 'Annual Service'],
    price: 2499,
    mrp: 2999,
    emiPerMonth: 0,
    rating: null,
    reviewCount: 0,
    inStock: true,
    isSmartIoT: false,
    hasCopperAlkaline: false,
    isBestseller: false,
    isFeatured: false,
    colorName: null,
    swatchHex: null,
    variantIds: [],
    images: {
      primary: 'assets/images/brand/lineup-500-series.png',
      gallery: [],
      alt: 'PureLee purifier lineup shown as representative artwork for the 6-stage service kit',
      objectPosition: 'center center'
    },
    visualAccent: 'linear-gradient(135deg, #DBEAFE 0%, #DCFCE7 55%, #E0F5FE 100%)',
    visualIcon: 'package-check',
    specs: {
      technology: 'Complete 6-stage replacement filter bundle',
      includedFilters: SERVICE_KIT_FILTER_NAMES,
      firmwareVersion: '2.2.0'
    },
    highlights: [
      'Includes replacement filters for all six stages',
      'Bundle pricing for scheduled annual servicing',
      'Uses the Smart Purifier v2.2.0 lifecycle limits'
    ],
    shortDesc: 'A six-stage replacement filter bundle for annual purifier servicing.',
    description: 'Complete annual replacement bundle containing the Pre-Filter, Sediment Filter, Pre-Carbon, Post-Carbon, UF Membrane and UV Filter components.',
    quizProfile: {
      waterSources: ['borewell', 'municipal', 'tanker', 'mixed'],
      familySizes: ['1-3', '4-6', '6+'],
      priority: []
    }
  });

  var products = PRODUCTS.concat(SPARE_PRODUCTS, [SERVICE_KIT]);

  var CATEGORIES = [
    {
      id: 'smart-ro',
      label: 'Smart RO',
      icon: 'droplets',
      tagline: 'Connected multi-stage purification'
    },
    {
      id: 'copper-alkaline',
      label: 'Copper Alkaline',
      icon: 'sparkles',
      tagline: 'Copper, Zinc and Alkaline mineral care'
    },
    {
      id: 'classic-ro',
      label: 'Classic RO',
      icon: 'filter',
      tagline: 'Reliable RO with essential purification'
    },
    {
      id: 'uv',
      label: 'UV Purifiers',
      icon: 'sun',
      tagline: 'UV + UF disinfection options'
    },
    {
      id: 'commercial',
      label: 'Commercial RO',
      icon: 'factory',
      tagline: 'Site-configured commercial treatment'
    },
    {
      id: 'spares',
      label: 'Filter Spares',
      icon: 'wrench',
      tagline: 'Genuine replacement filters and service kits'
    }
  ];

  var AMC_PLANS = [
    {
      id: 'silver',
      name: 'Silver',
      description: 'Essential scheduled maintenance for compatible PureLee purifiers.',
      isSmartIoT: false,
      features: ['Preventive service visit', 'System cleaning and performance check', 'Local service support'],
      terms: [
        { durationYears: 1, price: 1499, mrp: 1799 },
        { durationYears: 2, price: 2699, mrp: 3598 }
      ]
    },
    {
      id: 'gold',
      name: 'Gold',
      description: 'Expanded maintenance coverage with periodic water-quality checks.',
      isSmartIoT: false,
      features: ['Two scheduled service visits per year', 'Water TDS and system performance checks', 'Priority local service support'],
      terms: [
        { durationYears: 1, price: 2499, mrp: 2999 },
        { durationYears: 2, price: 4499, mrp: 5998 }
      ]
    },
    {
      id: 'smart-iot-platinum',
      name: 'Smart IoT Platinum',
      description: 'Maintenance for compatible Smart IoT purifiers with connected filter tracking.',
      isSmartIoT: true,
      features: ['Scheduled preventive service', 'Smart IoT filter and TDS monitoring', 'Priority service coordination'],
      terms: [
        { durationYears: 1, price: 3499, mrp: 4199 },
        { durationYears: 2, price: 6399, mrp: 8398 }
      ]
    }
  ];

  function sortProducts(list, sort) {
    var sorted = list.slice();
    var comparators = {
      'price-asc': function (a, b) {
        return a.price - b.price;
      },
      'price-desc': function (a, b) {
        return b.price - a.price;
      },
      rating: function (a, b) {
        return (b.rating || 0) - (a.rating || 0) || b.reviewCount - a.reviewCount;
      },
      discount: function (a, b) {
        return getDiscountPercent(b) - getDiscountPercent(a);
      },
      featured: function (a, b) {
        return Number(b.isFeatured) - Number(a.isFeatured) ||
          Number(b.isBestseller) - Number(a.isBestseller) ||
          (b.rating || 0) - (a.rating || 0) ||
          b.reviewCount - a.reviewCount;
      }
    };
    var comparator = comparators[sort] || comparators.featured;

    return sorted.sort(function (a, b) {
      return comparator(a, b) || a.id.localeCompare(b.id);
    });
  }

  function applyLimit(list, limit) {
    if (limit === undefined || limit === null) {
      return list;
    }

    var count = Number(limit);
    if (!Number.isFinite(count) || count < 0) {
      return list;
    }
    return list.slice(0, Math.floor(count));
  }

  function getDiscountPercent(product) {
    if (!product || !Number.isFinite(product.mrp) || product.mrp <= 0 ||
      !Number.isFinite(product.price) || product.mrp < product.price) {
      return 0;
    }
    return Math.round(((product.mrp - product.price) / product.mrp) * 100);
  }

  function filterProducts(options) {
    var criteria = options || {};
    var query = String(criteria.query || '').trim().toLowerCase();
    var minPrice = criteria.minPrice === undefined || criteria.minPrice === null || criteria.minPrice === ''
      ? null
      : Number(criteria.minPrice);
    var maxPrice = criteria.maxPrice === undefined || criteria.maxPrice === null || criteria.maxPrice === ''
      ? null
      : Number(criteria.maxPrice);

    var filtered = products.filter(function (product) {
      if (query) {
        var searchable = [
          product.name,
          product.shortName,
          product.series,
          product.tag,
          product.shortDesc,
          product.description
        ].concat(product.badges, product.highlights).join(' ').toLowerCase();
        if (searchable.indexOf(query) === -1) {
          return false;
        }
      }

      if (criteria.category && criteria.category !== 'all' && product.category !== criteria.category) {
        return false;
      }
      if (Number.isFinite(minPrice) && product.price < minPrice) {
        return false;
      }
      if (Number.isFinite(maxPrice) && product.price > maxPrice) {
        return false;
      }
      if (criteria.smartOnly === true && !product.isSmartIoT) {
        return false;
      }
      if (criteria.copperOnly === true && !product.hasCopperAlkaline) {
        return false;
      }
      if (criteria.inStockOnly === true && !product.inStock) {
        return false;
      }
      return true;
    });

    return sortProducts(filtered, criteria.sort || 'featured');
  }

  function recommendProducts(options) {
    var preferences = options || {};
    var candidates = products.filter(function (product) {
      return product.category !== 'spares';
    });

    return candidates.map(function (product) {
      var score = 0;
      var reasons = [];
      var profile = product.quizProfile;

      if (preferences.waterSource) {
        if (profile.waterSources.indexOf(preferences.waterSource) !== -1) {
          score += 3;
          reasons.push('fits ' + preferences.waterSource + ' water');
        } else {
          score -= 2;
        }
      }

      if (preferences.familySize) {
        if (profile.familySizes.indexOf(preferences.familySize) !== -1) {
          score += 3;
          reasons.push('suits a ' + preferences.familySize + ' person household');
        } else {
          score -= 2;
        }
      }

      if (typeof preferences.smartIoT === 'boolean') {
        if (product.isSmartIoT === preferences.smartIoT) {
          score += 4;
          if (preferences.smartIoT) {
            reasons.push('includes Smart IoT monitoring');
          }
        } else {
          score -= 3;
        }
      }

      if (typeof preferences.copperAlkaline === 'boolean') {
        if (product.hasCopperAlkaline === preferences.copperAlkaline) {
          score += preferences.copperAlkaline ? 4 : 1;
          if (preferences.copperAlkaline) {
            reasons.push('includes Copper, Zinc and Alkaline mineral care');
          }
        } else if (preferences.copperAlkaline) {
          score -= 1;
        }
      }

      if (product.isFeatured) {
        score += 1;
      }
      if (product.isBestseller) {
        score += 1;
      }

      return {
        product: product,
        score: score,
        matchReason: reasons.length
          ? 'Good fit: ' + reasons.join('; ') + '.'
          : 'Recommended as a versatile purifier for your household profile.'
      };
    }).sort(function (a, b) {
      return b.score - a.score ||
        Number(b.product.isFeatured) - Number(a.product.isFeatured) ||
        a.product.price - b.product.price ||
        a.product.id.localeCompare(b.product.id);
    }).slice(0, 3).map(function (recommendation) {
      return Object.assign({}, recommendation.product, {
        matchReason: recommendation.matchReason
      });
    });
  }

  var catalog = {
    products: products,
    categories: CATEGORIES,
    sixStageFilters: SIX_STAGE_FILTERS,
    amcPlans: AMC_PLANS,
    getAll: function () {
      return products.slice();
    },
    getById: function (id) {
      return products.filter(function (product) {
        return product.id === id;
      })[0] || null;
    },
    getBySlug: function (slug) {
      return products.filter(function (product) {
        return product.slug === slug;
      })[0] || null;
    },
    getByCategory: function (categoryId) {
      if (!categoryId) {
        return [];
      }
      return products.filter(function (product) {
        return product.category === categoryId;
      });
    },
    getSeries: function (seriesName) {
      if (!seriesName) {
        return [];
      }
      return products.filter(function (product) {
        return product.series === seriesName;
      });
    },
    getBestsellers: function (limit) {
      return applyLimit(sortProducts(products.filter(function (product) {
        return product.isBestseller;
      }), 'featured'), limit);
    },
    getFeatured: function (limit) {
      return applyLimit(sortProducts(products.filter(function (product) {
        return product.isFeatured;
      }), 'featured'), limit);
    },
    getVariants: function (productId) {
      var product = products.filter(function (item) {
        return item.id === productId;
      })[0];
      if (!product || !product.variantIds.length) {
        return [];
      }
      var variantIds = [product.id].concat(product.variantIds);
      return products.filter(function (item) {
        return variantIds.indexOf(item.id) !== -1;
      });
    },
    getDiscountPercent: getDiscountPercent,
    filterProducts: filterProducts,
    recommendProducts: recommendProducts
  };

  if (typeof window !== 'undefined') {
    window.PureLeeCatalog = catalog;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = catalog;
  }
}());
