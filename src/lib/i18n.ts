export type AppLanguage = "en" | "ar";

export interface Translations {
  appName: string;
  regionTag: string;
  onboardingHeadline: string;
  onboardingSubtitle: string;
  enterStudio: string;
  nav: {
    studio: string;
    market: string;
    prizes: string;
    brands: string;
    profile: string;
  };
  auth: {
    eyebrow: string;
    title: string;
    subtitle: string;
    continueGoogle: string;
    tabSignIn: string;
    tabSignUp: string;
    fullNamePlaceholder: string;
    emailPlaceholder: string;
    passwordPlaceholder: string;
    signInBtn: string;
    createAccountBtn: string;
    orDivider: string;
    continueGuest: string;
    checkEmailNotice: string;
  };
  studio: {
    welcomeBack: string;
    heroTitle: string;
    tabs: {
      create: string;
      gallery: string;
      activity: string;
      statistics: string;
    };
    steps: {
      step1: string;
      step2: string;
      step3Concepts: string;
      step3Blueprint: string;
      step4Concepts: string;
      step5Blueprint: string;
    };
    step1: {
      addPhoto: string;
      uploadHint: string;
      useCamera: string;
      scaleNote: string;
      samplesTitle: string;
      continueBtn: string;
      photosSelected: string;
    };
    step2: {
      toolsTitle: string;
      goalTitle: string;
      exploreIdeasBtn: string;
      backBtn: string;
    };
    loader: {
      analyzing: string;
      safety: string;
      concepts: string;
      manual: string;
      subtitle: string;
      timeoutError: string;
    };
    concepts: {
      heading: string;
      subheading: string;
      generateBlueprint: string;
      elseDifferentIdeas: string;
      backToConstraints: string;
      renderingPreview: string;
      wasteSaved: string;
    };
    focus: {
      autoIdeas: string;
      customFocus: string;
      inputPlaceholder: string;
      addBtn: string;
      selectedLabel: string;
      clearBackToAuto: string;
      presetLabel: string;
      showAll: string;
      showLess: string;
      pickTagPrompt: string;
    };
    blueprint: {
      cardInventory: string;
      cardMeasureMark: string;
      cardCutPrep: string;
      cardPunchHole: string;
      cardTrimStraw: string;
      cardTrimPunch: string;
      cardThreadStraw: string;
      cardAssembly: string;
      cardGlueCure: string;
      cardFillWater: string;
      cardFillSoil: string;
      cardFinal: string;
      detectedItems: string;
      toolsChecklist: string;
      measureAction: string;
      cutAction: string;
      punchAction: string;
      trimAction: string;
      threadAction: string;
      threadWickAction: string;
      threadSpinnerAction: string;
      waterAction: string;
      soilAction: string;
      assemblyAction: string;
      glueAction: string;
      iBuiltThis: string;
      builtConfirmed: string;
      verifiedInActivity: string;
      saveBlueprint: string;
      savedToActivity: string;
      refineStep: string;
      rateBlueprint: string;
      feedbackTags: string[];
      refinePlaceholder: string;
      submitFeedback: string;
      cancel: string;
      scanAnother: string;
      finishingTitle: string;
      finishingSubtitle: string;
      bestFinishBtn: string;
      generatingFinish: string;
      bestFinishTitle: string;
    };
    activity: {
      heading: string;
      newBlueprint: string;
      backToActivity: string;
    };
    stats: {
      weeklyMass: string;
      materialMix: string;
    };
  };
  market: {
    eyebrow: string;
    title: string;
    searchPlaceholder: string;
    featured: string;
    directPickup: string;
    allCreations: string;
    noFees: string;
    pieceLeft: string;
    available: string;
    category: string;
    quantity: string;
    condition: string;
    verifiedCreator: string;
    localPickupPrice: string;
    requestSeller: string;
    contactTitle: string;
    whatsappBtn: string;
    orInApp: string;
    sendProposal: string;
    listNewItem: string;
    publishBtn: string;
    resetFilters: string;
    emptyTitle: string;
    emptyDesc: string;
  };
  brands: {
    eyebrow: string;
    title: string;
    subtitle: string;
    visitBtn: string;
    studioAddress: string;
    dropOffPolicy: string;
    saveLocation: string;
    directions: string;
    allCities: string;
  };
  prizes: {
    eyebrow: string;
    title: string;
    subtitle: string;
    balanceLabel: string;
    catalogHeading: string;
  };
  profile: {
    levelBadge: string;
    wasteDiverted: string;
    blueprintsBuilt: string;
    co2Prevented: string;
    savedBlueprints: string;
    bookmarkedPieces: string;
    dailyFeed: string;
    accountTitle: string;
    settingsTitle: string;
    signInGoogle: string;
    signInAccount: string;
    signOut: string;
    displayNameLabel: string;
    saveName: string;
    languageTitle: string;
    appearanceTitle: string;
    lightMode: string;
    darkMode: string;
    replayWelcome: string;
    localModeNote: string;
    guestSubtitle: string;
    noSavedBlueprints: string;
    noBookmarks: string;
  };
}

export const DICTIONARY: Record<AppLanguage, Translations> = {
  en: {
    appName: "Scrapie",
    regionTag: "Egypt & MENA",
    onboardingHeadline: "Turn everyday waste into studio-grade design.",
    onboardingSubtitle:
      "Snap your recyclables, chat with Scrapie for precision blueprints, earn +100 pts per real build, and trade locally.",
    enterStudio: "Get Started",
    nav: {
      studio: "Studio",
      market: "Market",
      prizes: "Prizes",
      brands: "Brands",
      profile: "Profile",
    },
    auth: {
      eyebrow: "Creator Workspace",
      title: "Sign in to Scrapie",
      subtitle:
        "Save custom upcycling blueprints, track your CO₂ impact, and trade pieces locally.",
      continueGoogle: "Continue with Google",
      tabSignIn: "Sign In",
      tabSignUp: "Create Account",
      fullNamePlaceholder: "Your full name",
      emailPlaceholder: "Email address",
      passwordPlaceholder: "Password (6+ characters)",
      signInBtn: "Sign In with Email",
      createAccountBtn: "Create Account",
      orDivider: "or use email",
      continueGuest: "Continue as Guest",
      checkEmailNotice:
        "Confirmation link sent! Please check your inbox to activate your account.",
    },
    studio: {
      welcomeBack: "Welcome back,",
      heroTitle: "Help us save the earth",
      tabs: {
        create: "Create",
        gallery: "Gallery",
        activity: "Saved",
        statistics: "Statistics",
      },
      steps: {
        step1: "Step 1 • Multi-Photo Capture",
        step2: "Step 2 • Tools & Goal",
        step3Concepts: "Step 3 • Smart Vision Analysis",
        step3Blueprint: "Preparing Technical Blueprint",
        step4Concepts: "Step 3 • Choose From 3 Concepts",
        step5Blueprint: "Step 4 • Technical Blueprint",
      },
      step1: {
        addPhoto: "Add Photo",
        uploadHint: "Upload Photo",
        useCamera: "Use Camera",
        scaleNote: "Place a coin or card nearby (flat or upright) for cm scale",
        samplesTitle: "Instant Test Samples",
        continueBtn: "Tools & Build Goal",
        photosSelected: "photo(s) ready",
      },
      step2: {
        toolsTitle: "Available Tools",
        goalTitle: "Build Goal",
        exploreIdeasBtn: "Explore 3 Ideas",
        backBtn: "Back",
      },
      loader: {
        analyzing: "Analyzing materials & scale…",
        safety: "Checking material safety…",
        concepts: "Crafting 3 upcycling concepts…",
        manual: "Preparing your step-by-step guide…",
        subtitle: "Calibrating real-world dimensions & structural joins",
        timeoutError: "Request timed out after 35s. Tap Retry to try again.",
      },
      concepts: {
        heading: "3 Tailored Concepts",
        subheading: "Swipe to compare styled previews, then generate your manual.",
        generateBlueprint: "Generate Blueprint",
        elseDifferentIdeas: "Else — Show 3 Different Ideas",
        backToConstraints: "Adjust Tools",
        renderingPreview: "Styling concept preview…",
        wasteSaved: "waste saved",
      },
      focus: {
        autoIdeas: "Auto",
        customFocus: "Customize",
        inputPlaceholder: "Type a goal, e.g. Laptop Stand, Cable Organizer…",
        addBtn: "Add",
        selectedLabel: "Active Focus",
        clearBackToAuto: "Clear",
        presetLabel: "Popular Categories",
        showAll: "Show all tags",
        showLess: "Show less",
        pickTagPrompt: "Pick or type a tag above",
      },
      blueprint: {
        cardInventory: "Parts Inventory",
        cardMeasureMark: "Measure & Mark",
        cardCutPrep: "Cut & Keep",
        cardPunchHole: "Punch Hole",
        cardTrimStraw: "Trim Straw",
        cardTrimPunch: "Trim & Punch",
        cardThreadStraw: "Thread Straw",
        cardAssembly: "Join & Align",
        cardGlueCure: "Glue & Cure",
        cardFillWater: "Fill Water",
        cardFillSoil: "Pebbles & Soil",
        cardFinal: "Final Inspection",
        detectedItems: "Detected Items",
        toolsChecklist: "Tools Checklist",
        measureAction: "Exact Measurement & Mark",
        cutAction: "Cut & Keep Segment",
        punchAction: "Center Hole Punch",
        trimAction: "Trim, Smooth & Prep",
        threadAction: "Thread Axle / Part Through Hole",
        threadWickAction: "Thread Wick Through Cap",
        threadSpinnerAction: "Thread Pivot Straw Through Hub",
        waterAction: "Reservoir Water Level",
        soilAction: "Pebble & Soil Layers",
        assemblyAction: "Assembly Joinery",
        glueAction: "Adhesive & Cure Time",
        iBuiltThis: "I Built This",
        builtConfirmed: "Built & Logged to Impact!",
        verifiedInActivity: "Verified in Activity",
        saveBlueprint: "Save Blueprint",
        savedToActivity: "Saved to Activity",
        refineStep: "Rate & Refine",
        rateBlueprint: "Rate this blueprint (improves AI accuracy)",
        feedbackTags: [
          "Steps Accurate",
          "Exact Measurements",
          "Missing Step Detail",
          "Cut Height Off",
          "Love Aesthetic",
        ],
        refinePlaceholder:
          "Optional note: e.g. make cut 2 cm taller or suggest glue alternative…",
        submitFeedback: "Save Feedback",
        cancel: "Cancel",
        scanAnother: "Scan another waste photo",
        finishingTitle: "Finishing & Aesthetic Highlights",
        finishingSubtitle:
          "Elevate your functional build into a sleek, studio-grade piece",
        bestFinishBtn: "Show Realistic Finish",
        generatingFinish: "Rendering styled finish…",
        bestFinishTitle: "Styled Final Finish Preview",
      },
      activity: {
        heading: "Saved Library",
        newBlueprint: "+ New Blueprint",
        backToActivity: "Back to Saved",
      },
      stats: {
        weeklyMass: "Weekly Diverted Mass",
        materialMix: "Upcycled Material Mix",
      },
    },
    market: {
      eyebrow: "Local Circular Exchange",
      title: "Recycled Market",
      searchPlaceholder: "Search lamps, denim, Cairo, Alexandria…",
      featured: "Featured Creations",
      directPickup: "Direct pickup",
      allCreations: "All Creations",
      noFees: "No fees • Local meetup",
      pieceLeft: "piece left",
      available: "available",
      category: "Category",
      quantity: "Quantity",
      condition: "Condition",
      verifiedCreator: "Verified Creator",
      localPickupPrice: "Local Pickup Price",
      requestSeller: "Request & Contact Seller",
      contactTitle: "Direct Meetup Coordination",
      whatsappBtn: "Coordinate via WhatsApp",
      orInApp: "or send in-app message",
      sendProposal: "Send Pickup Proposal",
      listNewItem: "List Recycled Item",
      publishBtn: "Publish to Local Market",
      resetFilters: "Reset filters",
      emptyTitle: "No creations match your filter",
      emptyDesc: "Try clearing your search or switching back to All.",
    },
    brands: {
      eyebrow: "Verified MENA Directory",
      title: "Sustainable Brands",
      subtitle:
        "Circular studios producing recycled goods and accepting clean material drop-offs across Egypt & the Middle East.",
      visitBtn: "Explore Studio",
      studioAddress: "Studio Address",
      dropOffPolicy: "Material Drop-off Policy",
      saveLocation: "Save Drop-off Location",
      directions: "Directions",
      allCities: "All Cities",
    },
    prizes: {
      eyebrow: "Maker Rewards Store",
      title: "Prizes & Vouchers",
      subtitle:
        "Verify your real DIY builds for +100 pts each. Reach 2,000 pts to unlock eco-brand coupons.",
      balanceLabel: "Your Points Balance",
      catalogHeading: "Available Vouchers",
    },
    profile: {
      levelBadge: "Level 4 Circular Maker",
      wasteDiverted: "Waste Diverted",
      blueprintsBuilt: "Blueprints Built",
      co2Prevented: "CO₂ Prevented",
      savedBlueprints: "Saved Blueprints",
      bookmarkedPieces: "Bookmarked Market Pieces",
      dailyFeed: "Daily Circular Feed",
      accountTitle: "Account",
      settingsTitle: "Profile Settings",
      signInGoogle: "Sign in with Google",
      signInAccount: "Sign In / Create Account",
      signOut: "Sign Out",
      displayNameLabel: "Display Name",
      saveName: "Save",
      languageTitle: "Language / اللغة",
      appearanceTitle: "Appearance",
      lightMode: "Light",
      darkMode: "Dark",
      replayWelcome: "Replay Welcome Screen",
      localModeNote: "Local workspace mode • Connect cloud keys for sync",
      guestSubtitle: "Guest Mode • Circular Maker",
      noSavedBlueprints: "Generate and save a blueprint in Studio to inspect it anytime here.",
      noBookmarks: "Bookmark creations in the Market tab to track local finds here.",
    },
  },
  ar: {
    appName: "سكرابي",
    regionTag: "مصر والشرق الأوسط",
    onboardingHeadline: "حوّل المخلفات اليومية إلى تصاميم ذكية.",
    onboardingSubtitle:
      "صوّر أي خامة مع سكرابي، احصل على مخطط عملي دقيق، واربح +١٠٠ نقطة مع كل عمل حقيقي.",
    enterStudio: "ابدأ الآن",
    nav: {
      studio: "الاستوديو",
      market: "السوق",
      prizes: "الجوائز",
      brands: "العلامات",
      profile: "حسابي",
    },
    auth: {
      eyebrow: "مساحة الصانع الدائري",
      title: "سجّل الدخول إلى سكرابي",
      subtitle:
        "احفظ مخططات إعادة التدوير وتابع أثرك البيئي وتبادل القطع محلياً.",
      continueGoogle: "المتابعة باستخدام Google",
      tabSignIn: "تسجيل الدخول",
      tabSignUp: "إنشاء حساب",
      fullNamePlaceholder: "الاسم الكامل",
      emailPlaceholder: "البريد الإلكتروني",
      passwordPlaceholder: "كلمة المرور (٦ أحرف فأكثر)",
      signInBtn: "الدخول بالبريد الإلكتروني",
      createAccountBtn: "إنشاء حساب جديد",
      orDivider: "أو عبر البريد الإلكتروني",
      continueGuest: "المتابعة كضيف",
      checkEmailNotice:
        "تم إرسال رابط التفعيل! يرجى فحص بريدك الإلكتروني لتأكيد الحساب.",
    },
    studio: {
      welcomeBack: "مرحباً بعودتك،",
      heroTitle: "ساعدنا في حماية الأرض",
      tabs: {
        create: "إنشاء",
        gallery: "المعرض",
        activity: "المحفوظات",
        statistics: "الإحصائيات",
      },
      steps: {
        step1: "الخطوة ١ • التقاط الصور",
        step2: "الخطوة ٢ • الأدوات والهدف",
        step3Concepts: "الخطوة ٣ • تحليل ذكي للمواد",
        step3Blueprint: "إعداد المخطط الهندسي",
        step4Concepts: "الخطوة ٣ • اختر من ٣ أفكار",
        step5Blueprint: "الخطوة ٤ • المخطط التفصيلي",
      },
      step1: {
        addPhoto: "إضافة صورة",
        uploadHint: "رفع صورة",
        useCamera: "استخدم الكاميرا",
        scaleNote: "ضع عملة معدنية أو بطاقة بجانب العنصر (مسطحة أو عمودية) لضبط المقاس",
        samplesTitle: "عينات تجريبية فورية",
        continueBtn: "الأدوات وهدف التصميم",
        photosSelected: "صورة جاهزة",
      },
      step2: {
        toolsTitle: "الأدوات المتاحة",
        goalTitle: "هدف التصميم",
        exploreIdeasBtn: "استكشف ٣ أفكار",
        backBtn: "رجوع",
      },
      loader: {
        analyzing: "جاري تحليل المواد والأبعاد…",
        safety: "جاري فحص معايير السلامة…",
        concepts: "جاري ابتكار ٣ أفكار عملية…",
        manual: "جاري إعداد دليل التركيب خطوة بخطوة…",
        subtitle: "معايرة المقاسات الواقعية ونقاط التثبيت",
        timeoutError: "انتهت مهلة الطلب (٣٥ ثانية). اضغط إعادة المحاولة.",
      },
      concepts: {
        heading: "٣ أفكار مصممة لموادك",
        subheading: "تصفح المعاينات المنسقة ثم أنشئ المخطط الكامل للفكرة المناسبة.",
        generateBlueprint: "إنشاء المخطط",
        elseDifferentIdeas: "أخرى — اعرض ٣ أفكار مختلفة",
        backToConstraints: "تعديل الأدوات",
        renderingPreview: "جاري تنسيق صورة الفكرة…",
        wasteSaved: "مخلفات موفرة",
      },
      focus: {
        autoIdeas: "تلقائي",
        customFocus: "تخصيص",
        inputPlaceholder: "اكتب هدفك مثل: حامل لابتوب، منظم أسلاك…",
        addBtn: "إضافة",
        selectedLabel: "التركيز النشط",
        clearBackToAuto: "مسح",
        presetLabel: "فئات جاهزة",
        showAll: "عرض كل الفئات",
        showLess: "عرض أقل",
        pickTagPrompt: "اختر أو اكتب فئة أعلاه",
      },
      blueprint: {
        cardInventory: "جرد الأجزاء",
        cardMeasureMark: "القياس والتحديد",
        cardCutPrep: "القص والفرز",
        cardPunchHole: "ثقب الغطاء",
        cardTrimStraw: "قص الشفاطة",
        cardTrimPunch: "التشذيب والثقب",
        cardThreadStraw: "تمرير الشفاطة",
        cardAssembly: "التجميع والمحاذاة",
        cardGlueCure: "اللصق والتثبيت",
        cardFillWater: "ملء الماء",
        cardFillSoil: "الحصى والتربة",
        cardFinal: "الفحص النهائي",
        detectedItems: "العناصر المكتشفة",
        toolsChecklist: "قائمة الأدوات",
        measureAction: "المقاسات وعلامات القص",
        cutAction: "إجراء القص والجزء المحتفظ به",
        punchAction: "تحديد وثقب منتصف الغطاء",
        trimAction: "تجهيز وتنعيم الحواف",
        threadAction: "تمرير المحور عبر الثقب",
        threadWickAction: "تمرير الفتيل عبر الغطاء",
        threadSpinnerAction: "تمرير محور الدوران عبر الغطاء",
        waterAction: "منسوب الماء في الخزان",
        soilAction: "طبقات الحصى والتربة",
        assemblyAction: "تفاصيل التجميع",
        glueAction: "نقاط الغراء وزمن الجفاف",
        iBuiltThis: "لقد صنعت هذا",
        builtConfirmed: "تم البناء وتسجيل الأثر!",
        verifiedInActivity: "موثق في سجل النشاط",
        saveBlueprint: "حفظ المخطط",
        savedToActivity: "تم الحفظ في النشاط",
        refineStep: "تقييم وتحسين",
        rateBlueprint: "قيّم هذا المخطط (يساعد على تحسين الدقة)",
        feedbackTags: [
          "الخطوات دقيقة",
          "مقاسات مضبوطة",
          "تفصيلة ناقصة",
          "ارتفاع القص غير دقيق",
          "تصميم أنيق",
        ],
        refinePlaceholder:
          "ملاحظة اختيارية: مثلاً زيادة ارتفاع القص ٢ سم أو بديل للغراء…",
        submitFeedback: "حفظ التقييم",
        cancel: "إلغاء",
        scanAnother: "مسح صور مخلفات جديدة",
        finishingTitle: "لمسات التشطيب والجمال",
        finishingSubtitle:
          "ارتقِ بالقطعة العملية إلى تصميم أنيق بمظهر احترافي",
        bestFinishBtn: "عرض الشكل الواقعي",
        generatingFinish: "جاري تصور التشطيب الأنيق…",
        bestFinishTitle: "معاينة التشطيب النهائي الأنيق",
      },
      activity: {
        heading: "المخططات المحفوظة",
        newBlueprint: "+ مخطط جديد",
        backToActivity: "العودة للنشاط",
      },
      stats: {
        weeklyMass: "الكتلة المحوّلة أسبوعياً",
        materialMix: "توزيع المواد المعاد تدويرها",
      },
    },
    market: {
      eyebrow: "تبادل دائري محلي",
      title: "سوق التدوير",
      searchPlaceholder: "ابحث عن مصابيح، دنيم، القاهرة، الإسكندرية…",
      featured: "إبداعات مختارة",
      directPickup: "استلام مباشر",
      allCreations: "كل الإبداعات",
      noFees: "بدون رسوم • لقاء محلي",
      pieceLeft: "قطعة متبقية",
      available: "متاح",
      category: "الفئة",
      quantity: "الكمية",
      condition: "الحالة",
      verifiedCreator: "صانع موثق",
      localPickupPrice: "سعر الاستلام المحلي",
      requestSeller: "طلب والتواصل مع الصانع",
      contactTitle: "تنسيق الاستلام المباشر",
      whatsappBtn: "التنسيق عبر واتساب",
      orInApp: "أو أرسل رسالة داخل التطبيق",
      sendProposal: "إرسال طلب الاستلام",
      listNewItem: "إضافة قطعة معاد تدويرها",
      publishBtn: "نشر في السوق المحلي",
      resetFilters: "إعادة ضبط الفلاتر",
      emptyTitle: "لا توجد نتائج مطابقة",
      emptyDesc: "جرّب مسح البحث أو العودة إلى عرض الكل.",
    },
    brands: {
      eyebrow: "دليل الشرق الأوسط الموثق",
      title: "العلامات المستدامة",
      subtitle:
        "استوديوهات دائرية تصنع منتجات معاد تدويرها وتستقبل الخامات النظيفة في مصر والمنطقة.",
      visitBtn: "استكشف العلامة",
      studioAddress: "عنوان الاستوديو",
      dropOffPolicy: "سياسة استقبال الخامات",
      saveLocation: "حفظ نقطة التسليم",
      directions: "الاتجاهات",
      allCities: "كل المدن",
    },
    prizes: {
      eyebrow: "متجر مكافآت الصنّاع",
      title: "الجوائز والقسائم",
      subtitle:
        "وثّق أعمالك الحقيقية لتربح +١٠٠ نقطة لكل عمل. عند وصولك إلى ٢٬٠٠٠ نقطة تُفتح قسائم العلامات المستدامة.",
      balanceLabel: "رصيد نقاطك",
      catalogHeading: "القسائم المتاحة",
    },
    profile: {
      levelBadge: "صانع دائري • المستوى ٤",
      wasteDiverted: "نفايات تم تحويلها",
      blueprintsBuilt: "مخططات منفذة",
      co2Prevented: "انبعاثات CO₂ موفرة",
      savedBlueprints: "المخططات المحفوظة",
      bookmarkedPieces: "قطع السوق المحفوظة",
      dailyFeed: "السجل الدائري اليومي",
      accountTitle: "الحساب",
      settingsTitle: "إعدادات الحساب",
      signInGoogle: "تسجيل الدخول عبر Google",
      signInAccount: "تسجيل الدخول / إنشاء حساب",
      signOut: "تسجيل الخروج",
      displayNameLabel: "الاسم المعروض",
      saveName: "حفظ",
      languageTitle: "اللغة / Language",
      appearanceTitle: "المظهر",
      lightMode: "فاتح",
      darkMode: "داكن",
      replayWelcome: "إعادة عرض شاشة الترحيب",
      localModeNote: "وضع العمل المحلي • اربط الحساب للمزامنة السحابية",
      guestSubtitle: "وضع الضيف • صانع دائري",
      noSavedBlueprints: "أنشئ واحفظ مخططاً في الاستوديو لفتحه هنا في أي وقت.",
      noBookmarks: "احفظ القطع المفضلة من السوق لمتابعتها هنا.",
    },
  },
};
