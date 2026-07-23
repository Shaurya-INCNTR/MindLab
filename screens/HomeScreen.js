import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  View, Text, StyleSheet, Linking, TouchableOpacity, Image,
  SafeAreaView, Animated, Easing, Dimensions, ScrollView, Platform,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from 'react-native-elements';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';
import { buildApiUrl } from '../config/apiConfig';
import { webFetch } from '../config/apiConfig.web';
import { storage } from '../utils/WebUtils';
import { getAppSetting } from '../utils/AppSettingsManager';
import YouTubeBackground from '../components/YouTubeBackground';

export const BRAND_ORANGE = '#d97706';
export const BRAND_GREEN  = '#059669';

const IS_WEB = Platform.OS === 'web';
const { height: SH } = Dimensions.get('window');
const HOME_BG_VIDEO_IDS = ['46Rud_EEYcc', '-iz_QXCCeDY'];

// ── palette ──────────────────────────────────────────────────────────────────
const P = {
  cream:    '#faf8f5',
  cream2:   '#f4f1eb',
  cream3:   '#ece8e0',
  white:    '#ffffff',
  charcoal: '#1c1917',
  stone:    '#78716c',
  stone2:   '#a8a29e',
  amber:    '#d97706',
  amberDk:  '#92400e',
  amberLt:  '#fef3c7',
  border:   '#e7e2d8',
  navy:     '#1e3a5f',
};

// ── calendar helpers ──────────────────────────────────────────────────────────
const DAYS  = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const DAYS_S = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const MONS_S = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const SUBJ_COLORS = { Chess:'#059669', Robotics:'#2563eb', Math:'#d97706', Coding:'#7c3aed', AI:'#db2777', Python:'#0891b2' };
const PALETTE     = ['#059669','#2563eb','#d97706','#7c3aed','#db2777','#0891b2','#dc2626','#65a30d'];
const subjColor = (n) => {
  if (!n) return P.stone;
  if (SUBJ_COLORS[n]) return SUBJ_COLORS[n];
  let h = 0; for (const c of n) h = c.charCodeAt(0)+((h<<5)-h);
  return PALETTE[Math.abs(h) % PALETTE.length];
};

const PARTNERS = [
  ['chess-pawn','ChessKid','https://www.chesskid.com/','Online chess platform for kids — puzzles, video lessons & friendly games.'],
  ['stairs','Chess Steps','https://www.chess-steps.com/','A structured chess curriculum that builds skills step by step.'],
  ['chess-knight','NJ State Chess','https://njscf.org/','New Jersey’s scholastic chess federation — tournaments & rankings.'],
  ['chess-king','US Chess','https://new.uschess.org/','The official governing body for chess in the United States.'],
  ['chess-queen','FIDE','https://fide.com/','The World Chess Federation — international ratings & titles.'],
  ['calculator-variant','Beast Academy','https://beastacademy.com/','Engaging, comic-style advanced math curriculum for kids.'],
  ['brain','Art of Problem Solving','https://artofproblemsolving.com/','Rigorous math curriculum and online classes for advanced students.'],
  ['trophy-award','MOEMS','https://moems.org/','Math Olympiads for Elementary & Middle Schools competitions.'],
  ['math-integral','Math Kangaroo','https://mathkangaroo.org/','An international math competition for students grades 1–12.'],
  ['toy-brick','LEGO','https://www.lego.com/','Hands-on building sets that power our robotics curriculum.'],
  ['robot','FIRST Lego League','https://www.firstlegoleague.org/','Robotics competitions for kids using LEGO Mindstorms & Spike.'],
  ['robot-industrial','VEX Robotics','https://www.vexrobotics.com/','A competitive robotics platform used in our advanced classes.'],
];

const fmtCampDates = (start, end) => {
  if (!start) return '';
  const s = new Date(start + 'T00:00:00');
  const e = end ? new Date(end + 'T00:00:00') : s;
  const sm = MONS_S[s.getMonth()], em = MONS_S[e.getMonth()];
  return sm === em
    ? `${sm} ${s.getDate()} – ${e.getDate()}`
    : `${sm} ${s.getDate()} – ${em} ${e.getDate()}`;
};
const CAMP_DAY_ABBR = {Monday:'Mon',Tuesday:'Tue',Wednesday:'Wed',Thursday:'Thu',Friday:'Fri',Saturday:'Sat',Sunday:'Sun'};
const fmtCampDays = (days) => {
  if (!days) return '';
  const arr = Array.isArray(days) ? days : [];
  if (!arr.length) return '';
  const wkdays = ['Monday','Tuesday','Wednesday','Thursday','Friday'];
  if (wkdays.every(d => arr.includes(d)) && arr.length === 5) return 'Mon–Fri';
  return arr.map(d => CAMP_DAY_ABBR[d] || d).join(', ');
};

const fmt12 = (t) => {
  if (!t) return '';
  const [h, m] = String(t).slice(0,5).split(':').map(Number);
  if (isNaN(h)) return t;
  return `${h%12||12}:${String(m||0).padStart(2,'0')} ${h>=12?'PM':'AM'}`;
};
const fmtHr = (h) => `${h%12||12}:00 ${h>=12?'PM':'AM'}`;
const monOf = (d) => { const r=new Date(d); r.setHours(0,0,0,0); const w=r.getDay(); r.setDate(r.getDate()-(w===0?6:w-1)); return r; };
const addD  = (d,n) => { const r=new Date(d); r.setDate(r.getDate()+n); return r; };
const iso   = (d)   => d.toISOString().slice(0,10);

// calendar grid: ScrollView on mobile so 7 columns don't squeeze into 375px
const CalendarGridWrap = IS_WEB ? View : ScrollView;

// ─────────────────────────────────────────────────────────────────────────────
const HomeScreen = ({ navigation }) => {
  const [giftOk,    setGiftOk]    = useState(false);
  const [classes,   setClasses]   = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [refreshing,setRefreshing]= useState(false);
  const [wkOffset,  setWkOffset]  = useState(0);
  const [greetIdx,  setGreetIdx]  = useState(0);
  const [isLoggedIn,setIsLoggedIn]= useState(false);
  const [scheduleSeason, setScheduleSeason] = useState('Summer');
  const [camps,         setCamps]         = useState([]);
  const [hoveredCampId, setHoveredCampId] = useState(null);

  const GREETS = ['Hello!','Hola!','Bonjour!','Hallo!','Ciao!','Привет!','你好!','नमस्ते!','Olá!'];

  const fadeIn    = useRef(new Animated.Value(0)).current;
  const slideY    = useRef(new Animated.Value(16)).current;
  const gFade     = useRef(new Animated.Value(1)).current;
  const [hoveredCard, setHoveredCard] = useState(-1);

  const cardAnims = useRef(
    Array.from({length:8}, () => ({ op: new Animated.Value(0), y: new Animated.Value(36) }))
  ).current;
  const hoverAnims = useRef(
    Array.from({length:8}, () => new Animated.Value(1))
  ).current;
  const bubbleAnims = useRef(
    Array.from({length:8}, () => new Animated.Value(0))
  ).current;

  const [hoveredPartner, setHoveredPartner] = useState(-1);
  const partnerAnims = useRef(
    Array.from({length:PARTNERS.length}, () => new Animated.Value(0))
  ).current;

  const pageScrollRef          = useRef(null);
  const groupClassSecY         = useRef(0);
  const campSecY               = useRef(0);
  const scrollToGroupClasses   = () => { if (pageScrollRef.current) pageScrollRef.current.scrollTo({ y: groupClassSecY.current, animated: true }); };
  const scrollToCamps          = () => { if (pageScrollRef.current) pageScrollRef.current.scrollTo({ y: campSecY.current, animated: true }); };

  const campScrollRef          = useRef(null);
  const campScrollXRef         = useRef(0);
  const campContentWidthRef    = useRef(0);
  const campContainerWidthRef  = useRef(0);
  const campPausedRef          = useRef(false);
  const campAutoXRef           = useRef(0);
  const [campScrollX,    setCampScrollX]    = useState(0);
  const [campMaxScrollX, setCampMaxScrollX] = useState(0);
  const CAMP_STEP = IS_WEB ? 240 : 210;

  // mini strip — driven by Animated.loop so it never stops
  const campMiniTranslateX  = useRef(new Animated.Value(0)).current;
  const campMiniHalfWidthRef = useRef(0);
  const campMiniAnimRef      = useRef(null);
  const campMiniFlashAnim    = useRef(new Animated.Value(1)).current;

  const campActualMax = () => Math.max(0, campContentWidthRef.current - campContainerWidthRef.current);

  const scrollCampsLeft  = () => {
    campPausedRef.current = true;
    campAutoXRef.current = Math.max(0, campAutoXRef.current - CAMP_STEP);
    if (campScrollRef.current) campScrollRef.current.scrollTo({ x: campAutoXRef.current, animated: true });
  };
  const scrollCampsRight = () => {
    campPausedRef.current = true;
    campAutoXRef.current = Math.min(campActualMax(), campAutoXRef.current + CAMP_STEP);
    if (campScrollRef.current) campScrollRef.current.scrollTo({ x: campAutoXRef.current, animated: true });
  };

  // Smooth continuous scroll via requestAnimationFrame — 0.5 px/frame ≈ 30 px/s
  useEffect(() => {
    if (!IS_WEB) return;
    let rafId;
    const SPEED = 2;
    const tick = () => {
      if (!campPausedRef.current && campScrollRef.current) {
        const maxX = campActualMax();
        if (maxX > 0) {
          campAutoXRef.current += SPEED;
          if (campAutoXRef.current >= maxX) campAutoXRef.current = 0;
          campScrollRef.current.scrollTo({ x: campAutoXRef.current, animated: false });
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Flash animation for "SUMMER CAMPS 2026" label
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(campMiniFlashAnim, { toValue: 0.15, duration: 550, useNativeDriver: true }),
        Animated.timing(campMiniFlashAnim, { toValue: 1,    duration: 550, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, []);

  const startCampMiniAnim = () => {
    const halfW = campMiniHalfWidthRef.current;
    if (halfW <= 0) return;
    if (campMiniAnimRef.current) campMiniAnimRef.current.stop();
    campMiniTranslateX.setValue(0);
    campMiniAnimRef.current = Animated.loop(
      Animated.timing(campMiniTranslateX, {
        toValue: -halfW,
        duration: halfW * 18,   // 18 ms/px ≈ 55 px/s — steady ticker pace
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    campMiniAnimRef.current.start();
  };

  const campHoverAnims  = useRef(new Map()).current;
  const campBubbleAnims = useRef(new Map()).current;
  const getCampHoverAnim  = (id) => { if (!campHoverAnims.has(id))  campHoverAnims.set(id,  new Animated.Value(1)); return campHoverAnims.get(id); };
  const getCampBubbleAnim = (id) => { if (!campBubbleAnims.has(id)) campBubbleAnims.set(id, new Animated.Value(0)); return campBubbleAnims.get(id); };
  const handleCampHoverIn  = (id) => {
    setHoveredCampId(id);
    Animated.spring(getCampHoverAnim(id),  { toValue:1.3, useNativeDriver:true, tension:300, friction:10 }).start();
    Animated.spring(getCampBubbleAnim(id), { toValue:1,   useNativeDriver:true, tension:280, friction:16 }).start();
  };
  const handleCampHoverOut = (id) => {
    setHoveredCampId(null);
    Animated.spring(getCampHoverAnim(id),  { toValue:1, useNativeDriver:true, tension:300, friction:10 }).start();
    Animated.timing(getCampBubbleAnim(id), { toValue:0, duration:140, useNativeDriver:true }).start();
  };

  const [hoveredChipId, setHoveredChipId] = useState(null);
  const chipAnims = useRef(new Map()).current;
  const getChipAnim = (id) => {
    if (!chipAnims.has(id)) chipAnims.set(id, new Animated.Value(1));
    return chipAnims.get(id);
  };
  const handleChipHoverIn = (id) => {
    setHoveredChipId(id);
    Animated.spring(getChipAnim(id), { toValue:1.16, useNativeDriver:true, tension:300, friction:10 }).start();
  };
  const handleChipHoverOut = (id) => {
    setHoveredChipId(null);
    Animated.spring(getChipAnim(id), { toValue:1, useNativeDriver:true, tension:300, friction:10 }).start();
  };

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeIn, { toValue:1, duration:900, useNativeDriver:true }),
      Animated.timing(slideY, { toValue:0, duration:900, useNativeDriver:true }),
    ]).start();

    const t = setInterval(() => {
      Animated.sequence([
        Animated.timing(gFade, { toValue:0, duration:200, useNativeDriver:true }),
        Animated.timing(gFade, { toValue:1, duration:200, useNativeDriver:true }),
      ]).start();
      setGreetIdx(i => (i+1) % GREETS.length);
    }, 2800);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const count = giftOk ? 7 : 6;
    Animated.parallel(
      Array.from({length: count}, (_, i) =>
        Animated.parallel([
          Animated.timing(cardAnims[i].op, { toValue:1, duration:380, delay:150 + i*110, useNativeDriver:true }),
          Animated.timing(cardAnims[i].y,  { toValue:0, duration:380, delay:150 + i*110, useNativeDriver:true }),
        ])
      )
    ).start();
  }, [giftOk]);

  const fetchClasses = useCallback(async () => {
    try {
      const r = await webFetch(buildApiUrl('group-lessons/classes'), { method:'GET' });
      if (r.ok) { const d = await r.json(); setClasses(d.classes||[]); }
    } catch(_) {}
    setLoading(false); setRefreshing(false);
  }, []);

  const fetchCamps = useCallback(async () => {
    try {
      const r = await webFetch(buildApiUrl('summer-camps/active-camps'), { method:'GET' });
      if (r.ok) { const d = await r.json(); setCamps(d.camps||[]); }
    } catch(_) {}
  }, []);

  useEffect(() => {
    isFeatureEnabled('gift_cards').then(setGiftOk).catch(()=>{});
    fetchClasses();
    fetchCamps();
    storage.getItem('authToken').then(t => setIsLoggedIn(!!t)).catch(()=>{});
    getAppSetting('home_schedule_season', 'Summer').then(setScheduleSeason).catch(()=>{});
  }, []);

  // ── calendar ─────────────────────────────────────────────────────────────
  const wkStart = useMemo(() => addD(monOf(new Date()), wkOffset*7), [wkOffset]);
  const wkDates = useMemo(() => Array.from({length:7}, (_,i) => addD(wkStart,i)), [wkStart]);

  const wkClasses = useMemo(() => classes.filter(c =>
    ['open','full','in_progress'].includes(c.status) && DAYS.indexOf(c.day_of_week) !== -1
  ), [classes]);

  const forSlot = useCallback((di, hr) => wkClasses.filter(c => {
    if (DAYS.indexOf(c.day_of_week) !== di) return false;
    return (parseInt(String(c.start_time||'0').split(':')[0],10)||0) === hr;
  }), [wkClasses]);

  const calHours = useMemo(() => {
    let mn=8, mx=21;
    wkClasses.forEach(c => {
      const h = parseInt(String(c.start_time||'0').split(':')[0],10)||0;
      if (h<mn) mn=h; if (h+1>mx) mx=h+1;
    });
    const all = Array.from({length:mx-mn}, (_,i) => i+mn);
    return all.filter(hr => wkDates.some((_,di) => forSlot(di,hr).length>0));
  }, [wkClasses, wkDates, forSlot]);

  const legendSubjs = useMemo(() =>
    [...new Set(wkClasses.map(c=>c.subject_name).filter(Boolean))].sort(), [wkClasses]);

  const wkLabel = () => {
    const s=wkDates[0], e=wkDates[6];
    const sm=MONS_S[s.getMonth()], em=MONS_S[e.getMonth()];
    return sm===em
      ? `${sm} ${s.getDate()} – ${e.getDate()}, ${s.getFullYear()}`
      : `${sm} ${s.getDate()} – ${em} ${e.getDate()}, ${e.getFullYear()}`;
  };

  const maxWkOff = useMemo(() => {
    if (!classes.length) return 4;
    const mx = classes.reduce((m,c) => (c.end_date>m ? c.end_date : m), '');
    if (!mx) return 4;
    return Math.max(1, Math.ceil((new Date(mx+'T00:00:00') - monOf(new Date())) / 604800000));
  }, [classes]);

  // ── services ─────────────────────────────────────────────────────────────
  const services = [
    { icon:'chess-knight',  color:'#059669', title:'Chess',           desc:'Tournaments & expert coaching for all levels',       nav:()=>navigation.navigate('PublicTournamentList') },
    { icon:'school',        color:'#2563eb', title:'Private Lessons', desc:'1-on-1 instruction in Chess, Math, Coding & more',   nav:()=>navigation.navigate('PrivateLessons') },
    { icon:'account-group', color:'#7c3aed', title:'Group Classes',   desc:'Seasonal STEAM classes open to all ages',            nav: scrollToGroupClasses },
    { icon:'tent',          color:'#f97316', title:'Summer Camps',    desc:'Weekly day camps: Chess, Coding, Robotics & more',   nav: scrollToCamps },
    { icon:'robot',         color:'#d97706', title:'Robotics',         desc:'FIRST Lego League, VEX & hands-on engineering',     nav:()=>navigation.navigate('WhatWeDo') },
    { icon:'brain',         color:'#db2777', title:'AI & Coding',      desc:'Python, Scratch, and real-world AI projects',       nav:()=>navigation.navigate('WhatWeDo') },
    { icon:'hand-heart',    color:'#dc2626', title:'Support SJIC',     desc:'Help us expand our programs with a donation',       nav:()=>Linking.openURL('https://form.jotform.com/240076322745150') },
    ...(giftOk ? [{ icon:'gift', color:'#0891b2', title:'Gift Cards', desc:'E-Gift Cards redeemable for any program', nav:()=>navigation.navigate('Login',{redirectTo:'GiftCardHistory'}) }] : []),
  ];

  const openLink = (u) => Linking.openURL(u).catch(()=>{});

  const handleCardHoverIn = (i) => {
    setHoveredCard(i);
    Animated.spring(hoverAnims[i], { toValue:1.09, useNativeDriver:true, tension:320, friction:9 }).start();
    Animated.spring(bubbleAnims[i], { toValue:1, useNativeDriver:true, tension:280, friction:16 }).start();
  };
  const handleCardHoverOut = (i) => {
    setHoveredCard(-1);
    Animated.spring(hoverAnims[i], { toValue:1, useNativeDriver:true, tension:320, friction:9 }).start();
    Animated.timing(bubbleAnims[i], { toValue:0, duration:140, useNativeDriver:true }).start();
  };

  const handlePartnerHoverIn = (i) => {
    setHoveredPartner(i);
    Animated.spring(partnerAnims[i], { toValue:1, useNativeDriver:true, tension:280, friction:12 }).start();
  };
  const handlePartnerHoverOut = (i) => {
    setHoveredPartner(-1);
    Animated.spring(partnerAnims[i], { toValue:0, useNativeDriver:true, tension:280, friction:12 }).start();
  };

  // ─── render ──────────────────────────────────────────────────────────────
  return (
    <View style={s.root}>
      <ScrollView
        ref={pageScrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.sc}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={()=>{setRefreshing(true);fetchClasses();}} tintColor={P.amber}/>}
      >

        {/* ══ HERO ═════════════════════════════════════════════════════════ */}
        <View style={s.hero}>
          {/* background: looping video on web, static photo on native */}
          {IS_WEB ? (
            <YouTubeBackground videoIds={HOME_BG_VIDEO_IDS} />
          ) : (
            <Image
              source={require('./assets/background-image.jpg')}
              style={s.heroBg}
              resizeMode="cover"
            />
          )}
          {/* dark overlay — keeps all hero text/buttons legible over the video */}
          <View style={s.heroOverlay}/>

          <SafeAreaView style={s.heroSafe}>
            {/* nav — white on dark */}
            <View style={[s.nav, IS_WEB && s.navWeb]}>
              <View style={s.navLeft}>
                <Image source={require('./assets/logo.jpg')} style={s.navLogo}/>
                <View>
                  <Text style={s.navBrand}>SJIC</Text>
                  <Text style={s.navBrandSub}>South Jersey Innovation Center</Text>
                </View>
              </View>
              {IS_WEB ? (
                <View style={s.navLinks}>
                  {[
                    ['About',         ()=>navigation.navigate('WhatWeDo')],
                    ['Events',        ()=>navigation.navigate('PublicTournamentList')],
                    ['Group Classes', ()=>navigation.navigate('Login',{redirectTo:'BrowseGroupLessons'})],
                  ].map(([l,fn])=>(
                    <TouchableOpacity key={l} onPress={fn}><Text style={s.navLink}>{l}</Text></TouchableOpacity>
                  ))}
                  <TouchableOpacity style={s.navLoginBtn} onPress={()=>navigation.navigate('Login')}>
                    <Text style={s.navLoginTxt}>Login</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity style={s.navLoginBtn} onPress={()=>navigation.navigate('Login')}>
                  <Text style={s.navLoginTxt}>Login</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* hero body: left text + right What We Offer */}
            <View style={s.heroContent}>

              {/* left: school name + headline + CTAs */}
              <View style={s.heroLeft}>
                <Animated.View style={{opacity:fadeIn, transform:[{translateY:slideY}]}}>
                  <Text style={s.heroSchoolName}>SOUTH JERSEY INNOVATION CENTER</Text>
                  <Text style={s.headline}>Empowering{'\n'}Young Minds</Text>
                  <Text style={s.headlineSub}>Through STEAM Innovation</Text>
                  <View style={s.heroCtas}>
                    <TouchableOpacity style={s.btnPrimary} onPress={()=>navigation.navigate('Login')}>
                      <Text style={s.btnPrimaryTxt}>GET STARTED</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.btnOutline} onPress={()=>navigation.navigate('Login',{redirectTo:'BrowseGroupLessons'})}>
                      <Text style={s.btnOutlineTxt}>View Classes</Text>
                    </TouchableOpacity>
                  </View>
                </Animated.View>
              </View>

              {/* right: What We Offer — web only, animated */}
              {IS_WEB && (
                <View style={s.heroRight}>
                  <Text style={s.heroWWOLabel}>What We Offer</Text>
                  <View style={s.heroWWOList}>
                    {services.map((sv, i) => (
                      <Animated.View
                        key={sv.title}
                        style={[
                          { opacity: cardAnims[i].op, transform:[{translateY: cardAnims[i].y}, {scale: hoverAnims[i]}] },
                          IS_WEB && hoveredCard === i && { zIndex:10 },
                        ]}
                      >
                        <TouchableOpacity
                          style={[s.heroWWOCard, IS_WEB && hoveredCard === i && s.heroWWOCardHover]}
                          onPress={sv.nav}
                          activeOpacity={0.7}
                          {...(IS_WEB ? {
                            onMouseEnter: () => handleCardHoverIn(i),
                            onMouseLeave: () => handleCardHoverOut(i),
                          } : {})}
                        >
                          <MaterialCommunityIcons name={sv.icon} size={hoveredCard === i ? 22 : 18} color={hoveredCard === i ? P.amber : 'rgba(217,119,6,0.75)'}/>
                          <Text style={[s.heroWWOCardTitle, IS_WEB && hoveredCard === i && s.heroWWOCardTitleHover]}>{sv.title}</Text>
                          <MaterialCommunityIcons name="chevron-right" size={hoveredCard === i ? 16 : 14} color={hoveredCard === i ? P.amber : 'rgba(255,255,255,0.3)'} style={{marginLeft:'auto'}}/>
                        </TouchableOpacity>

                        {/* translucent info bubble — grows in on hover */}
                        <Animated.View
                          pointerEvents="none"
                          style={[
                            s.wwoBubble,
                            {
                              opacity: bubbleAnims[i],
                              transform: [{ scale: bubbleAnims[i].interpolate({ inputRange:[0,1], outputRange:[0.75,1] }) }],
                            },
                          ]}
                        >
                          <View style={s.wwoBubbleArrow}/>
                          <Text style={s.wwoBubbleTitle}>{sv.title}</Text>
                          <Text style={s.wwoBubbleDesc}>{sv.desc}</Text>
                        </Animated.View>
                      </Animated.View>
                    ))}
                  </View>
                </View>
              )}

            </View>

            {/* ── mini camp strip (above pillars) ───────────────────────── */}
            {camps.length > 0 && (
              <View style={s.campMiniWrap}>
                {/* flashing label overlay */}
                <Animated.View style={[s.campMiniFlashWrap, { opacity: campMiniFlashAnim }]} pointerEvents="none">
                  <Text style={s.campMiniFlashTxt}>
                    <Text style={{ color: '#f97316' }}>SUMMER CAMPS </Text>
                    <Text style={{ color: '#7AC143' }}>2026</Text>
                  </Text>
                </Animated.View>

              <View style={s.campMiniTrack}>
                <Animated.View
                  style={[s.campMiniInner, { transform: [{ translateX: campMiniTranslateX }] }]}
                  onLayout={(e) => {
                    const w = e.nativeEvent.layout.width;
                    if (w > 0 && campMiniHalfWidthRef.current === 0) {
                      campMiniHalfWidthRef.current = w / 2;
                      startCampMiniAnim();
                    }
                  }}
                >
                  {[...camps, ...camps].map((camp, idx) => {
                    const isOrange = (idx % camps.length) % 2 === 0;
                    const accent = isOrange ? '#f97316' : '#7AC143';
                    return (
                      <TouchableOpacity
                        key={`${camp.camp_id}-${idx}`}
                        style={[s.campMiniCard, { borderTopColor: accent, borderColor: accent + '55' }]}
                        activeOpacity={0.85}
                        onPress={() => navigation.navigate('Login', { redirectTo: 'BrowseCampsScreen' })}
                      >
                        <View style={[s.campMiniChip, { backgroundColor: accent + '44', borderColor: accent + '88' }]}>
                          <Text style={[s.campMiniChipTxt, { color: isOrange ? '#fed7aa' : '#d9f99d' }]} numberOfLines={1}>{camp.subject_name || 'General'}</Text>
                        </View>
                        <Text style={s.campMiniName} numberOfLines={1}>{camp.name}</Text>
                        <Text style={s.campMiniDates} numberOfLines={1}>{fmtCampDates(camp.week_start_date, camp.week_end_date)}</Text>
                        <Text style={[s.campMiniPrice, { color: accent }]}>${Number(camp.price || 0).toFixed(0)}<Text style={s.campMiniPriceUnit}>/wk</Text></Text>
                      </TouchableOpacity>
                    );
                  })}
                </Animated.View>
              </View>
              </View>
            )}

            {/* bottom program pillars */}
            <View style={s.heroPillars}>
              {[
                { title:'CHESS',           desc:'Expert coaching & tournaments for all levels.',      nav:()=>navigation.navigate('PublicTournamentList') },
                { title:'PRIVATE LESSONS', desc:'1-on-1 instruction in Chess, Math, Coding & more.', nav:()=>navigation.navigate('PrivateLessons') },
                { title:'GROUP CLASSES',   desc:'Seasonal STEAM classes open to ages 5–18.',          nav: scrollToGroupClasses },
                { title:'SUMMER CAMPS',    desc:'Weekly day camps: Chess, Coding, Robotics & more.',  nav: scrollToCamps },
              ].map((p, i) => (
                <React.Fragment key={p.title}>
                  {i > 0 && <View style={s.pillarDivider}/>}
                  <TouchableOpacity style={s.pillarItem} onPress={p.nav} activeOpacity={0.7}>
                    <Text style={s.pillarTitle}>{p.title}</Text>
                    <Text style={s.pillarDesc}>{p.desc}</Text>
                  </TouchableOpacity>
                </React.Fragment>
              ))}
            </View>
          </SafeAreaView>
        </View>

        {/* ══ CALENDAR ═════════════════════════════════════════════════════ */}
        <View style={[s.sec, s.calSecDark]} onLayout={(e) => { groupClassSecY.current = e.nativeEvent.layout.y; }}>
          {/* same background (video on web, photo on native) + dark overlay as the hero, so this section reads as a continuation of it */}
          {IS_WEB ? (
            <YouTubeBackground videoIds={HOME_BG_VIDEO_IDS} />
          ) : (
            <Image
              source={require('./assets/background-image.jpg')}
              style={s.calBg}
              resizeMode="cover"
            />
          )}
          <View style={s.calOverlay}/>
          <View style={[s.secInner, IS_WEB && s.secInnerWeb]}>
            <Text style={s.eyebrow}>Schedule</Text>
            <View style={s.calHeadRow}>
              <View>
                <Text style={[s.secTitle, s.calTitleDark]}>{scheduleSeason} Class Schedule</Text>
                <Text style={[s.calSub, s.calSubDark]}>Tap any class to enroll</Text>
              </View>
              <TouchableOpacity
                style={s.viewAllBtn}
                onPress={()=>navigation.navigate('Login',{redirectTo:'BrowseGroupLessons'})}
              >
                <Text style={s.viewAllTxt}>Browse All</Text>
                <MaterialCommunityIcons name="arrow-right" size={13} color={P.amber}/>
              </TouchableOpacity>
            </View>

            {/* week nav */}
            <View style={s.wkNav}>
              <TouchableOpacity
                style={[s.wkBtn, s.wkBtnDark, wkOffset===0 && s.wkBtnOff, wkOffset===0 && s.wkBtnOffDark]}
                onPress={()=>wkOffset>0 && setWkOffset(w=>w-1)}
                disabled={wkOffset===0}
              >
                <MaterialCommunityIcons name="chevron-left" size={19} color={wkOffset===0?P.stone2:P.amber}/>
              </TouchableOpacity>
              <Text style={[s.wkLabel, s.wkLabelDark]}>{wkLabel()}</Text>
              <TouchableOpacity
                style={[s.wkBtn, s.wkBtnDark, wkOffset>=maxWkOff && s.wkBtnOff, wkOffset>=maxWkOff && s.wkBtnOffDark]}
                onPress={()=>wkOffset<maxWkOff && setWkOffset(w=>w+1)}
                disabled={wkOffset>=maxWkOff}
              >
                <MaterialCommunityIcons name="chevron-right" size={19} color={wkOffset>=maxWkOff?P.stone2:P.amber}/>
              </TouchableOpacity>
            </View>

            {/* legend */}
            {legendSubjs.length > 0 && (
              <View style={s.legend}>
                {legendSubjs.map(n=>(
                  <View key={n} style={s.legendItem}>
                    <View style={[s.legendDot,{backgroundColor:subjColor(n)}]}/>
                    <Text style={[s.legendTxt, s.legendTxtDark]}>{n}</Text>
                  </View>
                ))}
              </View>
            )}

            {loading ? (
              <ActivityIndicator color={P.amber} style={{marginVertical:40}}/>
            ) : classes.length===0 ? (
              <View style={s.empty}>
                <MaterialCommunityIcons name="calendar-blank-outline" size={48} color="rgba(255,255,255,0.3)"/>
                <Text style={[s.emptyTxt, s.emptyTxtDark]}>No classes scheduled yet</Text>
              </View>
            ) : (
              <CalendarGridWrap
                style={s.gridWrap}
                {...(IS_WEB ? {} : { horizontal: true, showsHorizontalScrollIndicator: false })}
              >
                <View style={s.gridInner}>
                  {/* day headers */}
                  <View style={s.gridRow}>
                    <View style={[s.timeCol, s.timeColDark]}/>
                    {wkDates.map((d,i) => {
                      const today = iso(d)===iso(new Date());
                      return (
                        <View key={i} style={[s.dayCol, s.dayColDark, today && s.dayColToday, today && s.dayColTodayDark]}>
                          <Text style={[s.dayName, s.dayNameDark, today && s.dayNameToday]}>{DAYS_S[i]}</Text>
                          <Text style={[s.dayDate, s.dayDateDark, today && s.dayDateToday]}>{MONS_S[d.getMonth()]} {d.getDate()}</Text>
                        </View>
                      );
                    })}
                  </View>
                  {/* body rows */}
                  {calHours.map(hr => (
                    <View key={hr} style={s.gridRow}>
                      <View style={[s.timeCol, s.timeColDark]}>
                        <Text style={[s.timeTxt, s.timeTxtDark]}>{fmtHr(hr)}</Text>
                      </View>
                      {wkDates.map((_,di) => {
                        const chips = forSlot(di,hr);
                        return (
                          <View key={di} style={[s.bodyCell, s.bodyCellDark]}>
                            {chips.map(c => {
                              const col = subjColor(c.subject_name);
                              const weekDay  = iso(wkDates[di]);
                              const upcoming = c.start_date && weekDay < c.start_date;
                              const full     = !upcoming && (c.status==='full' || c.seats_remaining===0);
                              const badge    = upcoming ? {l:'UPCOMING',bg:'#7c3aed'} : full ? {l:'WAITLIST',bg:'#dc2626'} : null;
                              const chipHovered = IS_WEB && hoveredChipId === c.class_id;
                              return (
                                <Animated.View
                                  key={c.class_id}
                                  style={[
                                    { transform:[{ scale: getChipAnim(c.class_id) }] },
                                    chipHovered && { zIndex:30 },
                                  ]}
                                >
                                  <TouchableOpacity
                                    style={[
                                      s.chip,
                                      {borderLeftColor:col, backgroundColor:col+(chipHovered?'4d':'26'), opacity:upcoming?0.75:1},
                                      chipHovered && s.chipHover,
                                    ]}
                                    onPress={()=>navigation.navigate('Login',{redirectTo:'BrowseGroupLessons'})}
                                    activeOpacity={0.75}
                                    {...(IS_WEB ? {
                                      onMouseEnter: () => handleChipHoverIn(c.class_id),
                                      onMouseLeave: () => handleChipHoverOut(c.class_id),
                                    } : {})}
                                  >
                                    {badge && (
                                      <View style={[s.badge,{backgroundColor:badge.bg}]}>
                                        <Text style={s.badgeTxt}>{badge.l}</Text>
                                      </View>
                                    )}
                                    <Text style={[s.chipTitle, s.chipTitleDark]} numberOfLines={2}>{c.name}</Text>
                                    <Text style={[s.chipSub, s.chipSubDark]} numberOfLines={1}>
                                      {fmt12(c.start_time)}{c.subject_name ? ` · ${c.subject_name}` : ''}
                                    </Text>
                                    {c.instructor_name && <Text style={[s.chipInstr, s.chipInstrDark]} numberOfLines={1}>{c.instructor_name}</Text>}
                                    {upcoming && c.start_date && <Text style={s.chipUpcoming}>Starts {c.start_date}</Text>}
                                  </TouchableOpacity>
                                </Animated.View>
                              );
                            })}
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </View>
              </CalendarGridWrap>
            )}
          </View>
        </View>

        {/* ══ SUMMER CAMPS ════════════════════════════════════════════════ */}
        {camps.length > 0 && (
          <View style={[s.sec, s.calSecDark]} onLayout={(e) => { campSecY.current = e.nativeEvent.layout.y; }}>
            {IS_WEB ? (
              <YouTubeBackground videoIds={HOME_BG_VIDEO_IDS} />
            ) : (
              <Image source={require('./assets/background-image.jpg')} style={s.calBg} resizeMode="cover" />
            )}
            <View style={s.calOverlay}/>
            <View style={[s.secInner, IS_WEB && s.secInnerWeb]}>
              <Text style={s.eyebrow}>Summer 2026</Text>
              <View style={s.campHeadRow}>
                <Text style={[s.secTitle, s.calTitleDark]}>Summer Camps</Text>
                <View style={{flexDirection:'row', alignItems:'center', gap:8}}>
                  <TouchableOpacity
                    style={[s.wkBtn, s.wkBtnDark, campScrollX <= 0 && s.wkBtnOffDark]}
                    onPress={scrollCampsLeft}
                    disabled={campScrollX <= 0}
                  >
                    <MaterialCommunityIcons name="chevron-left" size={19} color={campScrollX <= 0 ? P.stone2 : P.amber}/>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[s.wkBtn, s.wkBtnDark, campScrollX >= campMaxScrollX - 10 && s.wkBtnOffDark]}
                    onPress={scrollCampsRight}
                    disabled={campScrollX >= campMaxScrollX - 10}
                  >
                    <MaterialCommunityIcons name="chevron-right" size={19} color={campScrollX >= campMaxScrollX - 10 ? P.stone2 : P.amber}/>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={s.viewAllBtn}
                    onPress={()=>navigation.navigate('Login',{redirectTo:'BrowseCampsScreen'})}
                  >
                    <Text style={s.viewAllTxt}>View All</Text>
                    <MaterialCommunityIcons name="arrow-right" size={13} color={P.amber}/>
                  </TouchableOpacity>
                </View>
              </View>
              <ScrollView
                ref={campScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={s.campRow}
                scrollEventThrottle={16}
                onScroll={(e) => {
                  const x = e.nativeEvent.contentOffset.x;
                  campScrollXRef.current = x;
                  setCampScrollX(x);
                }}
                onLayout={(e) => {
                  campContainerWidthRef.current = e.nativeEvent.layout.width;
                  setCampMaxScrollX(Math.max(0, campContentWidthRef.current - e.nativeEvent.layout.width));
                }}
                onContentSizeChange={(w) => {
                  campContentWidthRef.current = w;
                  setCampMaxScrollX(Math.max(0, w - campContainerWidthRef.current));
                }}
                {...(IS_WEB ? {
                  onMouseEnter: () => { campPausedRef.current = true; },
                  onMouseLeave: () => { campAutoXRef.current = campScrollXRef.current; campPausedRef.current = false; },
                } : {})}
              >
                {camps.map((camp) => {
                  const isFull   = camp.seats_remaining === 0 || camp.status === 'full';
                  const hovered  = IS_WEB && hoveredCampId === camp.camp_id;
                  const col      = subjColor(camp.subject_name);
                  return (
                    <Animated.View
                      key={camp.camp_id}
                      style={[
                        s.campCardWrap,
                        { transform:[{ scale: getCampHoverAnim(camp.camp_id) }] },
                        hovered && { zIndex:30 },
                      ]}
                    >
                      <TouchableOpacity
                        style={s.campCard}
                        activeOpacity={0.85}
                        onPress={()=>navigation.navigate('Login',{redirectTo:'BrowseCampsScreen'})}
                        {...(IS_WEB ? {
                          onMouseEnter: () => handleCampHoverIn(camp.camp_id),
                          onMouseLeave: () => handleCampHoverOut(camp.camp_id),
                        } : {})}
                      >
                        {isFull && (
                          <View style={s.campBadgeFull}>
                            <Text style={s.campBadgeTxt}>WAITLIST</Text>
                          </View>
                        )}
                        <View style={s.campSubjChip}>
                          <Text style={s.campSubjTxt}>{camp.subject_name || 'General'}</Text>
                        </View>
                        <View style={{flex:1}}>
                          <Text style={s.campName} numberOfLines={2}>{camp.name}</Text>
                          <Text style={s.campDates}>{fmtCampDates(camp.week_start_date, camp.week_end_date)}</Text>
                          <Text style={s.campDays} numberOfLines={1}>
                            {fmtCampDays(camp.days_of_week) || 'Mon–Fri'}{'  ·  '}{fmt12(camp.daily_start_time) || '9:00 AM'} – {fmt12(camp.daily_end_time) || '4:00 PM'}
                          </Text>
                        </View>
                        <View style={s.campFooter}>
                          <Text style={s.campPrice}>${Number(camp.price||0).toFixed(0)}<Text style={s.campPriceUnit}>/wk</Text></Text>
                          {!isFull && camp.seats_remaining <= 3 && (
                            <Text style={s.campSeatsWarn}>{camp.seats_remaining} left</Text>
                          )}
                        </View>
                      </TouchableOpacity>

                      {/* Details tooltip on hover */}
                      {IS_WEB && (
                        <Animated.View
                          pointerEvents="none"
                          style={[
                            s.campBubble,
                            {
                              opacity: getCampBubbleAnim(camp.camp_id),
                              transform:[
                                { translateX: '-50%' },
                                { scale: getCampBubbleAnim(camp.camp_id).interpolate({ inputRange:[0,1], outputRange:[0.8,1] }) },
                              ],
                            },
                          ]}
                        >
                          <View style={s.campBubbleArrow}/>
                          <Text style={s.campBubbleTitle}>{camp.name}</Text>
                          {camp.description ? <Text style={s.campBubbleDesc}>{camp.description}</Text> : null}
                          <View style={s.campBubbleRow}>
                            <MaterialCommunityIcons name="account-outline" size={13} color={P.stone2}/>
                            <Text style={s.campBubbleMeta}>{camp.instructor_name || 'Any Instructor'}</Text>
                          </View>
                          <View style={s.campBubbleRow}>
                            <MaterialCommunityIcons name="ticket-outline" size={13} color={P.stone2}/>
                            <Text style={s.campBubbleMeta}>
                              {isFull ? 'Waitlist only' : `${camp.seats_remaining} of ${camp.max_students} seats open`}
                            </Text>
                          </View>
                          <View style={s.campBubbleRow}>
                            <MaterialCommunityIcons name="tag-outline" size={13} color={P.stone2}/>
                            <Text style={s.campBubbleMeta}>{camp.season_name}</Text>
                          </View>
                        </Animated.View>
                      )}
                    </Animated.View>
                  );
                })}
              </ScrollView>
            </View>
          </View>
        )}

        {/* ══ PARTNERS ═════════════════════════════════════════════════════ */}
        <View style={s.sec}>
          <View style={[s.secInner, IS_WEB && s.secInnerWeb]}>
            <Text style={s.eyebrow}>Ecosystem</Text>
            <Text style={s.secTitle}>Our Partners</Text>
            <View style={s.partGrid}>
              {PARTNERS.map(([icon,name,url,desc], i)=>{
                const hovered = IS_WEB && hoveredPartner===i;
                return (
                  <Animated.View
                    key={name}
                    style={[
                      {
                        transform: [
                          { perspective: 800 },
                          { scale: partnerAnims[i].interpolate({inputRange:[0,1], outputRange:[1,1.08]}) },
                          { translateY: partnerAnims[i].interpolate({inputRange:[0,1], outputRange:[0,-6]}) },
                          { rotateX: partnerAnims[i].interpolate({inputRange:[0,1], outputRange:['0deg','10deg']}) },
                        ],
                      },
                      hovered && { zIndex:10 },
                    ]}
                  >
                    <TouchableOpacity
                      style={[s.partCard, hovered && s.partCardHover]}
                      onPress={()=>openLink(url)}
                      activeOpacity={0.8}
                      {...(IS_WEB ? {
                        onMouseEnter: () => handlePartnerHoverIn(i),
                        onMouseLeave: () => handlePartnerHoverOut(i),
                      } : {})}
                    >
                      <View style={[s.partIconWrap, hovered && s.partIconWrapHover]}>
                        <MaterialCommunityIcons name={icon} color={hovered ? P.white : P.amber} size={22}/>
                      </View>
                      <Text style={[s.partName, hovered && s.partNameHover]}>{name}</Text>
                    </TouchableOpacity>

                    {/* translucent info bubble — fades & grows in on hover */}
                    {IS_WEB && (
                      <Animated.View
                        pointerEvents="none"
                        style={[
                          s.partBubble,
                          {
                            opacity: partnerAnims[i],
                            transform: [
                              { translateX:'-50%' },
                              { scale: partnerAnims[i].interpolate({ inputRange:[0,1], outputRange:[0.85,1] }) },
                            ],
                          },
                        ]}
                      >
                        <View style={s.partBubbleArrow}/>
                        <Text style={s.partBubbleTitle}>{name}</Text>
                        <Text style={s.partBubbleDesc}>{desc}</Text>
                      </Animated.View>
                    )}
                  </Animated.View>
                );
              })}
            </View>
          </View>
        </View>

        {/* ══ CTA BANNER ═══════════════════════════════════════════════════ */}
        <LinearGradient colors={[P.amber, '#b45309']} style={s.ctaBanner}>
          <Text style={s.ctaTitle}>Ready to Begin?</Text>
          <Text style={s.ctaBody}>Join our growing community of curious learners in Cherry Hill, NJ.</Text>
          <View style={s.ctaBtns}>
            <TouchableOpacity style={s.ctaBtnWhite} onPress={()=>navigation.navigate('Login')}>
              <Text style={s.ctaBtnWhiteTxt}>Get Started</Text>
              <MaterialCommunityIcons name="arrow-right" color={P.amber} size={17}/>
            </TouchableOpacity>
            <TouchableOpacity style={s.ctaBtnOutline} onPress={()=>navigation.navigate('Login',{redirectTo:'BrowseGroupLessons'})}>
              <Text style={s.ctaBtnOutlineTxt}>View Classes</Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>

        {/* ══ FOOTER ═══════════════════════════════════════════════════════ */}
        <View style={s.footer}>
          <View style={[s.footerInner, IS_WEB && s.footerInnerWeb]}>
            <View style={s.footerBrand}>
              <Text style={s.footerLogo}>SJIC</Text>
              <Text style={s.footerSub}>South Jersey Innovation Center</Text>
              <Text style={s.footerAddr}>Cherry Hill, NJ</Text>
              <View style={s.socialRow}>
                <TouchableOpacity style={s.socBtn} onPress={()=>openLink('https://www.facebook.com/SJInnovationCenter/')}>
                  <Icon name="facebook" color={P.stone2} size={16}/>
                </TouchableOpacity>
                <TouchableOpacity style={s.socBtn} onPress={()=>openLink('https://www.youtube.com/@southjerseyinnovation')}>
                  <MaterialCommunityIcons name="youtube" color={P.stone2} size={16}/>
                </TouchableOpacity>
                <TouchableOpacity style={s.socBtn} onPress={()=>openLink('https://www.instagram.com/southjerseyinnovation/')}>
                  <MaterialCommunityIcons name="instagram" color={P.stone2} size={16}/>
                </TouchableOpacity>
                <TouchableOpacity style={s.socBtn} onPress={()=>openLink('https://incntr.com/')}>
                  <Icon name="globe" type="feather" color={P.stone2} size={16}/>
                </TouchableOpacity>
              </View>
            </View>
            <View style={s.footerCols}>
              <View style={s.footerCol}>
                <Text style={s.footerColHead}>Programs</Text>
                {[['Chess',()=>navigation.navigate('PublicTournamentList')],
                  ['Private Lessons',()=>navigation.navigate('PrivateLessons')],
                  ['Group Classes',()=>navigation.navigate('Login',{redirectTo:'BrowseGroupLessons'})],
                ].map(([l,fn])=>(
                  <TouchableOpacity key={l} onPress={fn}><Text style={s.footerLink}>{l}</Text></TouchableOpacity>
                ))}
              </View>
              <View style={s.footerCol}>
                <Text style={s.footerColHead}>Company</Text>
                {[['About',()=>navigation.navigate('WhatWeDo')],
                  ['Events',()=>navigation.navigate('PublicTournamentList')],
                  ['Donate',()=>openLink('https://form.jotform.com/240076322745150')],
                  ['Login',()=>navigation.navigate('Login')],
                ].map(([l,fn])=>(
                  <TouchableOpacity key={l} onPress={fn}><Text style={s.footerLink}>{l}</Text></TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
          <View style={s.footerBottom}>
            <Text style={s.copyright}>© 2025 South Jersey Innovation Center · All Rights Reserved</Text>
          </View>
        </View>

      </ScrollView>
    </View>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  root: { flex:1, backgroundColor:P.cream },
  sc:   { paddingBottom:0 },

  // ── hero ──
  hero: {
    ...(IS_WEB ? {minHeight:'100vh'} : {minHeight:SH}),
    overflow:'hidden',
  },
  heroBg: {
    position:'absolute', top:0, left:0, right:0, bottom:0,
    width:'100%', height:'100%',
  },
  heroOverlay: {
    position:'absolute', top:0, left:0, right:0, bottom:0,
    backgroundColor:'rgba(8,8,8,0.60)',
  },
  heroSafe: { flex:1, flexDirection:'column' },

  // nav — white on dark photo
  nav: { flexDirection:'row', alignItems:'center', justifyContent:'space-between', paddingHorizontal:24, paddingVertical:IS_WEB?28:16 },
  navWeb: { paddingHorizontal:80 },
  navLeft: { flexDirection:'row', alignItems:'center', gap:14 },
  navLogo: { width:IS_WEB?84:64, height:IS_WEB?84:64, borderRadius:12, resizeMode:'contain' },
  navBrand: { color:P.white, fontSize:IS_WEB?26:20, fontWeight:'800', letterSpacing:1 },
  navBrandSub: { color:'rgba(255,255,255,0.55)', fontSize:IS_WEB?13:11 },
  navLinks: { flexDirection:'row', alignItems:'center', gap:40 },
  navLink: { color:'rgba(255,255,255,0.85)', fontSize:17, fontWeight:'500' },
  navLoginBtn: { borderWidth:1.5, borderColor:'rgba(255,255,255,0.5)', paddingHorizontal:IS_WEB?26:18, paddingVertical:IS_WEB?12:10, borderRadius:4 },
  navLoginTxt: { color:P.white, fontSize:IS_WEB?16:15, fontWeight:'600', letterSpacing:0.5 },

  // hero body: split left + right
  heroContent: {
    flex:1,
    flexDirection: IS_WEB ? 'row' : 'column',
    alignItems: IS_WEB ? 'center' : 'stretch',
    paddingHorizontal: IS_WEB ? 80 : 28,
    paddingBottom: IS_WEB ? 48 : 24,
  },
  heroLeft: {
    flex:1,
    justifyContent:'center',
    alignItems: IS_WEB ? 'flex-start' : 'center',
  },
  heroRight: {
    width: IS_WEB ? 340 : 0,
    justifyContent:'center',
    paddingLeft: IS_WEB ? 48 : 0,
    borderLeftWidth: IS_WEB ? 1 : 0,
    borderLeftColor:'rgba(255,255,255,0.12)',
  },
  heroSchoolName: {
    color:'rgba(255,255,255,0.65)',
    fontSize:IS_WEB?12:10,
    fontWeight:'700',
    letterSpacing:IS_WEB?5:4,
    textTransform:'uppercase',
    marginBottom:IS_WEB?22:14,
    textAlign: IS_WEB ? 'left' : 'center',
  },
  headline: {
    color:P.white,
    fontSize:IS_WEB?68:36,
    fontWeight:'800',
    lineHeight:IS_WEB?76:44,
    marginBottom:IS_WEB?14:10,
    letterSpacing:IS_WEB?-2:-0.5,
    textAlign: IS_WEB ? 'left' : 'center',
  },
  headlineSub: {
    color:P.amber,
    fontSize:IS_WEB?26:17,
    fontWeight:'600',
    marginBottom:IS_WEB?36:24,
    letterSpacing:0.5,
    textAlign: IS_WEB ? 'left' : 'center',
  },
  heroCtas: { flexDirection:'row', gap:14, flexWrap:'wrap', justifyContent: IS_WEB ? 'flex-start' : 'center' },
  btnPrimary: {
    backgroundColor:P.amber,
    paddingHorizontal:IS_WEB?36:24, paddingVertical:IS_WEB?15:12, borderRadius:3,
  },
  btnPrimaryTxt: { color:P.white, fontSize:IS_WEB?13:12, fontWeight:'800', letterSpacing:1.5, textTransform:'uppercase' },
  btnOutline: {
    borderWidth:1.5, borderColor:'rgba(255,255,255,0.45)',
    paddingHorizontal:IS_WEB?36:24, paddingVertical:IS_WEB?15:12, borderRadius:3,
  },
  btnOutlineTxt: { color:P.white, fontSize:IS_WEB?13:12, fontWeight:'600', letterSpacing:0.5 },

  // What We Offer right panel
  heroWWOLabel: {
    color:'rgba(255,255,255,0.45)',
    fontSize:11, fontWeight:'700', letterSpacing:3,
    textTransform:'uppercase', marginBottom:16,
  },
  heroWWOList: { gap:8 },
  heroWWOCard: {
    flexDirection:'row', alignItems:'center', gap:12,
    backgroundColor:'rgba(255,255,255,0.07)',
    borderWidth:1, borderColor:'rgba(255,255,255,0.1)',
    borderRadius:8,
    paddingHorizontal:16, paddingVertical:12,
    cursor: IS_WEB ? 'pointer' : undefined,
  },
  heroWWOCardHover: {
    backgroundColor:'rgba(217,119,6,0.18)',
    borderColor: P.amber,
    ...(IS_WEB ? { boxShadow:'0 0 24px rgba(217,119,6,0.45), 0 4px 16px rgba(0,0,0,0.4)' } : {}),
  },
  heroWWOCardTitle: { color:P.white, fontSize:15, fontWeight:'600', flex:1 },
  heroWWOCardTitleHover: { color: P.amber, fontWeight:'700' },

  // translucent hover bubble — floats to the left of the hovered card
  wwoBubble: {
    position:'absolute',
    top:0, right:'100%', marginRight:16,
    width:230, zIndex:20,
    backgroundColor:'rgba(28,25,23,0.45)',
    borderWidth:1, borderColor:'rgba(217,119,6,0.4)',
    borderRadius:10, padding:14,
    ...(IS_WEB ? {
      backdropFilter:'blur(10px)',
      boxShadow:'0 10px 30px rgba(0,0,0,0.4)',
      transformOrigin:'right center',
    } : {}),
  },
  wwoBubbleArrow: {
    position:'absolute', top:16, right:-6,
    width:12, height:12,
    backgroundColor:'rgba(28,25,23,0.45)',
    borderTopWidth:1, borderRightWidth:1, borderColor:'rgba(217,119,6,0.4)',
    transform:[{rotate:'45deg'}],
  },
  wwoBubbleTitle: { color:P.amber, fontSize:13, fontWeight:'700', letterSpacing:0.3, marginBottom:5 },
  wwoBubbleDesc:  { color:'rgba(255,255,255,0.88)', fontSize:12.5, lineHeight:18 },

  // bottom program pillars
  heroPillars: {
    flexDirection:'row',
    borderTopWidth:1, borderTopColor:'rgba(255,255,255,0.15)',
    paddingVertical:IS_WEB?40:24,
    paddingHorizontal:IS_WEB?80:16,
    flexWrap: IS_WEB ? 'nowrap' : 'wrap',
  },
  pillarDivider: {
    width:1, backgroundColor:'rgba(255,255,255,0.15)',
    alignSelf:'stretch',
  },
  pillarItem: {
    flex:1, alignItems:'center', justifyContent:'center',
    paddingHorizontal:IS_WEB?32:10,
    ...(IS_WEB ? {} : {minWidth:'50%', paddingVertical:16}),
  },
  pillarTitle: {
    color:P.white,
    fontSize:IS_WEB?13:11,
    fontWeight:'800',
    letterSpacing:2.5,
    textTransform:'uppercase',
    marginBottom:IS_WEB?12:6,
    textAlign:'center',
  },
  pillarDesc: {
    color:'rgba(255,255,255,0.55)',
    fontSize:IS_WEB?13:11,
    textAlign:'center',
    lineHeight:IS_WEB?20:16,
  },

  // ── sections ──
  sec: { backgroundColor:P.cream, paddingVertical:IS_WEB?80:52 },
  secInner: { paddingHorizontal:20 },
  secInnerWeb: { maxWidth:1200, alignSelf:'center', width:'100%', paddingHorizontal:72 },
  eyebrow: { color:P.amber, fontSize:11, fontWeight:'700', letterSpacing:4, textTransform:'uppercase', marginBottom:10 },
  secTitle: { color:P.charcoal, fontSize:IS_WEB?40:24, fontWeight:'800', marginBottom:IS_WEB?44:28, letterSpacing:IS_WEB?-1:0 },

  // service cards
  svcGrid: { gap:IS_WEB?20:14 },
  svcGridWeb: { flexDirection:'row', flexWrap:'wrap' },
  svcCard: {
    ...(IS_WEB?{flexBasis:'23%',flexGrow:1,minWidth:200}:{}),
    backgroundColor:P.white, borderRadius:12, padding:IS_WEB?28:20,
    borderWidth:1, borderColor:P.border,
    shadowColor:'#00000012', shadowOffset:{width:0,height:2}, shadowOpacity:1, shadowRadius:8, elevation:2,
  },
  svcIconWrap: { width:48, height:48, borderRadius:12, borderWidth:1, alignItems:'center', justifyContent:'center', marginBottom:16 },
  svcTitle:  { color:P.charcoal, fontSize:IS_WEB?17:15, fontWeight:'700', marginBottom:8 },
  svcDesc:   { color:P.stone, fontSize:IS_WEB?14:13, lineHeight:IS_WEB?22:20, flex:1, marginBottom:16 },
  svcFooter: { flexDirection:'row', alignItems:'center', gap:4 },
  svcLink:   { fontSize:13, fontWeight:'700' },

  // calendar
  calHeadRow:{ flexDirection:'row', justifyContent:'space-between', alignItems:'flex-end', marginBottom:IS_WEB?28:20 },
  calSub:    { color:P.stone2, fontSize:IS_WEB?14:12, marginTop:4 },
  viewAllBtn:{ flexDirection:'row', alignItems:'center', gap:4 },
  viewAllTxt:{ color:P.amber, fontSize:14, fontWeight:'600' },

  wkNav:  { flexDirection:'row', alignItems:'center', gap:12, marginBottom:16 },
  wkBtn:  { width:34, height:34, borderRadius:8, borderWidth:1, borderColor:P.border, alignItems:'center', justifyContent:'center', backgroundColor:P.white },
  wkBtnOff:{ borderColor:P.cream3, backgroundColor:'transparent' },
  wkLabel:{ flex:1, color:P.charcoal, fontSize:IS_WEB?15:13, fontWeight:'700', textAlign:'center' },

  legend:    { flexDirection:'row', flexWrap:'wrap', gap:12, marginBottom:14 },
  legendItem:{ flexDirection:'row', alignItems:'center', gap:6 },
  legendDot: { width:10, height:10, borderRadius:5 },
  legendTxt: { color:P.stone, fontSize:12, fontWeight:'600' },

  empty:    { alignItems:'center', paddingVertical:52, gap:10 },
  emptyTxt: { color:P.stone2, fontSize:15 },

  // grid
  gridWrap: { width:'100%' },
  gridInner: IS_WEB ? { width:'100%' } : {},
  gridRow:  { flexDirection:'row', ...(IS_WEB ? {width:'100%'} : {}) },
  timeCol:  { width:IS_WEB?60:44, minHeight:60, backgroundColor:P.cream, borderWidth:1, borderColor:P.border, alignItems:'center', justifyContent:'center', paddingHorizontal:4 },
  timeTxt:  { color:P.stone2, fontSize:10, fontWeight:'600', textAlign:'center' },
  dayCol:   { ...(IS_WEB ? {flex:1, minWidth:0} : {width:70}), height:40, backgroundColor:P.white, borderWidth:1, borderColor:P.border, alignItems:'center', justifyContent:'center' },
  dayColToday: { backgroundColor:P.amberLt, borderColor:P.amber+'60' },
  dayName:     { color:P.stone, fontSize:11, fontWeight:'700', textTransform:'uppercase', letterSpacing:1 },
  dayDate:     { color:P.stone2, fontSize:11 },
  dayNameToday:{ color:P.amberDk },
  dayDateToday:{ color:P.amber, fontWeight:'700' },
  bodyCell: { ...(IS_WEB ? {flex:1, minWidth:0} : {width:70}), minHeight:60, backgroundColor:P.white, borderWidth:1, borderColor:P.border, padding:5, gap:5 },

  chip:     { borderLeftWidth:3, borderRadius:7, paddingHorizontal:7, paddingVertical:6, position:'relative', cursor: IS_WEB ? 'pointer' : undefined },
  chipHover: {
    opacity:1,
    shadowColor:'#000', shadowOffset:{width:0,height:10}, shadowOpacity:0.45, shadowRadius:18, elevation:12,
    ...(IS_WEB ? { boxShadow:'0 10px 28px rgba(0,0,0,0.5)' } : {}),
  },
  badge:    { position:'absolute', top:-5, right:-3, borderRadius:4, paddingHorizontal:5, paddingVertical:1, zIndex:1 },
  badgeTxt: { color:P.white, fontSize:8, fontWeight:'800', letterSpacing:0.5 },
  chipTitle:    { color:P.charcoal, fontSize:11, fontWeight:'700', lineHeight:15 },
  chipSub:      { color:P.stone,    fontSize:10, marginTop:2 },
  chipInstr:    { color:P.stone2,   fontSize:9,  marginTop:1 },
  chipUpcoming: { color:'#7c3aed',  fontSize:9,  marginTop:2, fontWeight:'600' },

  // dark variant overrides for the "Upcoming Classes" calendar — matches the
  // photo-hero theme at the top of the page instead of the light sections.
  calSecDark:      { position:'relative', overflow:'hidden', backgroundColor:P.charcoal },
  calBg:           { position:'absolute', top:0, left:0, right:0, bottom:0, width:'100%', height:'100%' },
  calOverlay:      { position:'absolute', top:0, left:0, right:0, bottom:0, backgroundColor:'rgba(8,8,8,0.60)' },
  calTitleDark:    { color:P.white },
  calSubDark:      { color:'rgba(255,255,255,0.45)' },
  wkBtnDark:       { borderColor:'rgba(255,255,255,0.18)', backgroundColor:'rgba(255,255,255,0.06)' },
  wkBtnOffDark:    { borderColor:'rgba(255,255,255,0.08)', backgroundColor:'transparent' },
  wkLabelDark:     { color:P.white },
  legendTxtDark:   { color:'rgba(255,255,255,0.55)' },
  emptyTxtDark:    { color:'rgba(255,255,255,0.35)' },
  timeColDark:     { backgroundColor:'rgba(0,0,0,0.3)', borderColor:'rgba(255,255,255,0.55)' },
  timeTxtDark:     { color:P.white, fontWeight:'700' },
  dayColDark:      { backgroundColor:'rgba(0,0,0,0.3)', borderColor:'rgba(255,255,255,0.55)' },
  dayColTodayDark: { backgroundColor:'rgba(217,119,6,0.3)', borderColor:P.amber },
  dayNameDark:     { color:P.white },
  dayDateDark:     { color:'rgba(255,255,255,0.85)' },
  bodyCellDark:    { backgroundColor:'rgba(0,0,0,0.22)', borderColor:'rgba(255,255,255,0.55)' },
  chipTitleDark:   { color:P.white },
  chipSubDark:     { color:'rgba(255,255,255,0.75)' },
  chipInstrDark:   { color:'rgba(255,255,255,0.6)' },

  // partners
  partGrid:{ flexDirection:'row', flexWrap:'wrap', gap:IS_WEB?14:10 },
  partCard:{
    backgroundColor:P.white, borderRadius:12, paddingVertical:IS_WEB?20:14, paddingHorizontal:IS_WEB?20:12,
    alignItems:'center', minWidth:IS_WEB?120:80, borderWidth:1, borderColor:P.border,
    cursor: IS_WEB ? 'pointer' : undefined,
    ...(IS_WEB ? { transitionProperty:'box-shadow, border-color', transitionDuration:'180ms' } : {}),
  },
  partCardHover:{
    borderColor: P.amber,
    shadowColor:'#000', shadowOffset:{width:0,height:14}, shadowOpacity:0.18, shadowRadius:20, elevation:10,
    ...(IS_WEB ? { boxShadow:'0 18px 30px rgba(28,25,23,0.16), 0 0 0 1px rgba(217,119,6,0.3)' } : {}),
  },
  partIconWrap:{
    width:40, height:40, borderRadius:20, backgroundColor:P.amberLt,
    alignItems:'center', justifyContent:'center', marginBottom:8,
    ...(IS_WEB ? { transitionProperty:'background-color', transitionDuration:'180ms' } : {}),
  },
  partIconWrapHover:{ backgroundColor:P.amber },
  partName:{ color:P.stone, fontSize:IS_WEB?12:10, fontWeight:'600', textAlign:'center' },
  partNameHover:{ color:P.charcoal },

  // translucent hover bubble — floats above the hovered partner card
  partBubble: {
    position:'absolute',
    bottom:'100%', left:'50%', marginBottom:10,
    width:210, zIndex:20,
    backgroundColor:'rgba(255,255,255,0.6)',
    borderWidth:1, borderColor:'rgba(217,119,6,0.35)',
    borderRadius:10, padding:14,
    ...(IS_WEB ? {
      backdropFilter:'blur(12px)',
      boxShadow:'0 14px 34px rgba(28,25,23,0.22)',
      transformOrigin:'center bottom',
    } : {}),
  },
  partBubbleArrow: {
    position:'absolute', bottom:-6, left:'50%', marginLeft:-6,
    width:12, height:12,
    backgroundColor:'rgba(255,255,255,0.6)',
    borderBottomWidth:1, borderRightWidth:1, borderColor:'rgba(217,119,6,0.35)',
    transform:[{rotate:'45deg'}],
  },
  partBubbleTitle: { color:P.amberDk, fontSize:13, fontWeight:'700', letterSpacing:0.3, marginBottom:5 },
  partBubbleDesc:  { color:P.charcoal, fontSize:12.5, lineHeight:18 },

  // cta banner
  ctaBanner: { paddingVertical:IS_WEB?88:60, paddingHorizontal:IS_WEB?72:28, alignItems:'center' },
  ctaTitle:  { color:P.white, fontSize:IS_WEB?48:26, fontWeight:'800', textAlign:'center', marginBottom:14, maxWidth:680, letterSpacing:IS_WEB?-1:0 },
  ctaBody:   { color:'rgba(255,255,255,0.8)', fontSize:IS_WEB?17:14, textAlign:'center', marginBottom:IS_WEB?36:24 },
  ctaBtns:   { flexDirection:'row', gap:14, flexWrap:'wrap', justifyContent:'center' },
  ctaBtnWhite:   { flexDirection:'row', alignItems:'center', gap:8, backgroundColor:P.white, paddingHorizontal:IS_WEB?32:22, paddingVertical:IS_WEB?15:12, borderRadius:8 },
  ctaBtnWhiteTxt:{ color:P.amber, fontSize:IS_WEB?15:14, fontWeight:'800' },
  ctaBtnOutline: { borderWidth:1.5, borderColor:'rgba(255,255,255,0.5)', paddingHorizontal:IS_WEB?32:22, paddingVertical:IS_WEB?15:12, borderRadius:8 },
  ctaBtnOutlineTxt:{ color:P.white, fontSize:IS_WEB?15:14, fontWeight:'600' },

  // summer camps section
  campSec:      { backgroundColor: P.cream2, paddingVertical: IS_WEB ? 72 : 48, borderBottomWidth:1, borderBottomColor: P.cream3 },
  campHeadRow:  { flexDirection:'row', justifyContent:'space-between', alignItems:'flex-end', marginBottom: IS_WEB ? 32 : 20 },
  campRow:      { gap: IS_WEB ? 20 : 14, paddingBottom: 8, paddingRight: 20 },
  campCardWrap: { position:'relative', cursor: IS_WEB ? 'pointer' : undefined },
  campCard: {
    width: IS_WEB ? 220 : 190,
    height: IS_WEB ? 210 : 195,
    backgroundColor: 'rgba(255,251,245,0.4)',
    borderRadius: 16,
    padding: IS_WEB ? 18 : 14,
    borderTopWidth: 4,
    borderTopColor: P.amber,
    borderWidth: 1,
    borderColor: 'rgba(217,119,6,0.4)',
    shadowColor:'#000', shadowOffset:{width:0,height:6}, shadowOpacity:0.18, shadowRadius:16, elevation:4,
    flexDirection: 'column',
  },
  campBadgeFull: { position:'absolute', top:10, right:10, backgroundColor:'#dc2626', borderRadius:5, paddingHorizontal:7, paddingVertical:2 },
  campBadgeTxt:  { color:P.white, fontSize:9, fontWeight:'800', letterSpacing:0.5 },
  campSubjChip:  { alignSelf:'flex-start', borderRadius:20, borderWidth:1, borderColor:'rgba(251,191,36,0.6)', backgroundColor:'rgba(217,119,6,0.4)', paddingHorizontal:9, paddingVertical:3, marginBottom:10 },
  campSubjTxt:   { fontSize:11, fontWeight:'700', color:'#fde68a' },
  campName:      { color:P.white, fontSize:IS_WEB?15:14, fontWeight:'800', lineHeight:20, marginBottom:8 },
  campDates:     { color:'#fbbf24', fontSize:IS_WEB?13:12, fontWeight:'700', marginBottom:3 },
  campDays:      { color:'rgba(255,255,255,0.75)', fontSize:IS_WEB?11:10, marginBottom:12 },
  campFooter:    { flexDirection:'row', alignItems:'center', justifyContent:'space-between', marginTop: 10 },
  campPrice:     { color:'#fbbf24', fontSize:IS_WEB?22:18, fontWeight:'800' },
  campPriceUnit: { fontSize:12, fontWeight:'500', color:'rgba(255,255,255,0.65)' },
  campSeatsWarn: { color:'#fca5a5', fontSize:11, fontWeight:'700' },

  campBubble: {
    position:'absolute',
    bottom:'105%', left:'50%',
    width: 230, zIndex:40,
    backgroundColor: P.white,
    borderWidth:1, borderColor: P.border,
    borderRadius:12, padding:14,
    ...(IS_WEB ? {
      backdropFilter:'blur(8px)',
      boxShadow:'0 14px 34px rgba(28,25,23,0.2)',
      transformOrigin:'center bottom',
    } : {}),
  },
  campBubbleArrow: {
    position:'absolute', bottom:-7, left:'50%', marginLeft:-6,
    width:12, height:12, backgroundColor:P.white,
    borderBottomWidth:1, borderRightWidth:1, borderColor:P.border,
    transform:[{rotate:'45deg'}],
  },
  campBubbleTitle: { color:P.charcoal, fontSize:13, fontWeight:'800', marginBottom:6 },
  campBubbleDesc:  { color:P.stone, fontSize:12, lineHeight:17, marginBottom:8 },
  campBubbleRow:   { flexDirection:'row', alignItems:'center', gap:5, marginTop:4 },
  campBubbleMeta:  { color:P.stone, fontSize:12 },

  // mini camp strip (above hero pillars)
  campMiniWrap:     { marginTop: 'auto', width: '100%' },
  campMiniTrack:    { width: '100%', overflow: 'hidden' },
  campMiniInner:    { flexDirection: 'row', gap: IS_WEB ? 12 : 10, paddingVertical: 10, paddingHorizontal: IS_WEB ? 16 : 10 },
  campMiniFlashWrap: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  campMiniFlashTxt: {
    fontSize: IS_WEB ? 32 : 22,
    fontWeight: '900',
    letterSpacing: IS_WEB ? 6 : 3,
    textTransform: 'uppercase',
    ...(IS_WEB ? { textShadow: `0 0 28px rgba(122,193,67,0.6), 0 0 14px rgba(249,115,22,0.6), 0 2px 8px rgba(0,0,0,0.95)` } : {}),
  },
  campMiniCard: {
    width: IS_WEB ? 170 : 150,
    height: IS_WEB ? 105 : 98,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
    padding: IS_WEB ? 12 : 10,
    borderTopWidth: 3,
    borderWidth: 1,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  campMiniChip: {
    alignSelf: 'flex-start',
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginBottom: 5,
  },
  campMiniChipTxt:  { fontSize: 9, fontWeight: '700' },
  campMiniName:     { color: P.white, fontSize: IS_WEB ? 12 : 11, fontWeight: '800', lineHeight: 15, flex: 1 },
  campMiniDates:    { color: 'rgba(255,255,255,0.7)', fontSize: 10, marginTop: 3 },
  campMiniPrice:    { fontSize: IS_WEB ? 16 : 14, fontWeight: '800', marginTop: 4 },
  campMiniPriceUnit:{ fontSize: 10, fontWeight: '500', color: 'rgba(255,255,255,0.6)' },

  // footer
  footer: { backgroundColor:P.charcoal },
  footerInner: { paddingHorizontal:24, paddingVertical:48, gap:40, borderBottomWidth:1, borderBottomColor:'rgba(255,255,255,0.08)' },
  footerInnerWeb: { flexDirection:'row', justifyContent:'space-between', paddingHorizontal:72, paddingVertical:60, gap:0, maxWidth:1400, alignSelf:'center', width:'100%' },
  footerBrand:{ gap:4 },
  footerLogo: { color:P.white, fontSize:IS_WEB?22:18, fontWeight:'800', letterSpacing:2 },
  footerSub:  { color:'rgba(255,255,255,0.3)', fontSize:12, marginTop:4 },
  footerAddr: { color:'rgba(255,255,255,0.2)', fontSize:11 },
  socialRow:  { flexDirection:'row', gap:8, marginTop:16 },
  socBtn:     { width:34, height:34, borderRadius:17, backgroundColor:'rgba(255,255,255,0.07)', alignItems:'center', justifyContent:'center' },
  footerCols: { flexDirection:'row', gap:IS_WEB?72:36 },
  footerCol:  { gap:10 },
  footerColHead: { color:P.white, fontSize:12, fontWeight:'700', letterSpacing:2, textTransform:'uppercase', marginBottom:4 },
  footerLink: { color:'rgba(255,255,255,0.4)', fontSize:14 },
  footerBottom:{ paddingVertical:18, paddingHorizontal:IS_WEB?72:24, backgroundColor:'#111110' },
  copyright:  { color:'rgba(255,255,255,0.2)', fontSize:12, textAlign:'center' },
});

export default HomeScreen;
