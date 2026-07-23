import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
  Linking,
  SafeAreaView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from 'react-native-elements';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const PrivateLessonsScreen = ({ navigation }) => {
  const [expandedProgram, setExpandedProgram] = useState(null);

  const programs = [
    {
      id: 'chess',
      title: 'Chess',
      icon: 'chess-knight',
      color: '#0284c7',
      email: 'chess@incntr.com',
      description: 'Learn valuable strategic thinking skills from our expert chess instructors.',
      levels: [
        {
          name: 'Beginner',
          grades: 'Grades K+',
          duration: '1 hour',
          description: 'Students are introduced to the game of chess, how pieces move & capture, chess rules, and how to start and finish a game successfully. Beginning players will learn the basics of chess tactics, understand draws and develop skill at finishing and winning a game with checkmate.'
        },
        {
          name: 'Advanced Beginner',
          grades: 'Grades K+',
          duration: '1 hour',
          description: 'Students build on the basics of the game of chess. While learning how the pieces move, students learn key strategies of each piece to develop good habits, building a solid foundation for success in chess and life.'
        },
        {
          name: 'Intermediate',
          grades: 'Grades 3-5 or USCF 300-700',
          duration: '1 hour',
          description: 'Students learn to create plans, identify targets and goals, gain understanding of piece relationships, look three moves ahead, calculate variations, and consider their opponent\'s defense.'
        },
        {
          name: 'Advanced Intermediate',
          grades: 'Grades 3-5 or USCF 800-1100',
          duration: '1 hour',
          description: 'Students become strong in tactics and look 4+ moves ahead. They can identify key imbalances, formulate long-term plans, understand more complex endgames, and develop the ability to visualize the chess board.'
        },
        {
          name: 'Elite',
          grades: 'Grades 5+ or USCF 1000+',
          duration: '1 hour',
          description: 'Students work towards becoming a chess master. They learn opening repertoires, develop deep calculation ability, and advanced endgame strategies. Elite students are encouraged to play in SJIC open tournaments.'
        }
      ]
    },
    {
      id: 'math',
      title: 'Math',
      icon: 'calculator-variant',
      color: '#f59e0b',
      email: 'math@incntr.com',
      description: 'SJIC offers enrichment math focusing on deep understanding through problem solving and reasoning.',
      levels: [
        {
          name: 'Math Enrichment - Grades 1/2',
          grades: 'Grades 1-2',
          duration: '1 hour',
          description: 'Beast Academy books starting with 1A will be our main workbooks. Main concepts include place value, arithmetic operations, basic understanding of fractions, measurement units, and spatial awareness through hands-on activities and games.'
        },
        {
          name: 'Math Enrichment - Grades 2/3',
          grades: 'Grades 2-3',
          duration: '1 hour',
          description: 'Beast Academy books starting with 2B. We\'ll build on students\' basic understanding of place values to make them comfortable working with large numbers, reinforce mental math and problem solving strategies.'
        },
        {
          name: 'Math Enrichment - Grades 3/4',
          grades: 'Grades 3-4',
          duration: '1 hour',
          description: 'Beast Academy level 3. We\'ll explore properties of numbers such as perfect squares and distributive property. Basic operations with simple fractions will be introduced.'
        },
        {
          name: 'Math Competitive - Grades 4/5',
          grades: 'Grades 4-5',
          duration: '1 hour',
          description: 'Beast Academy level 4. This is the year students are introduced to counting (precursor of combinatorics) and probability. Students are encouraged to participate in Math Kangaroo and MOEMS contests.'
        },
        {
          name: 'Math Competitive - Grades 5/6',
          grades: 'Grades 5-6',
          duration: '1 hour',
          description: 'Beast Academy level 5 continued with the Prealgebra AoPS textbook. Classical Pre Algebra topics will be covered, such as integers, solving linear equations, elements of number theory, and statistics.'
        },
        {
          name: 'Math Competitive - High School',
          grades: 'Grades 9-12',
          duration: '1 hour',
          description: 'The main focus is PreCalculus. Students will continue preparing for AMC10/AMC12 and Purple Comet competitions.'
        }
      ]
    },
    {
      id: 'coding',
      title: 'Coding & Computer Science',
      icon: 'code-braces',
      color: '#8b5cf6',
      email: 'coding@incntr.com',
      description: 'From games to websites to mobile apps, SJIC\'s coding classes let students design the tools that we all work with every day.',
      levels: [
        {
          name: 'Scratch Visual Programming',
          grades: 'All ages',
          duration: '1 hour',
          description: 'Scratch is a visual programming language developed by MIT Media Lab where kids can easily create and share their interactive stories, animation or simple games using drag-and-drop programming.'
        },
        {
          name: 'Python',
          grades: 'Ages 10+',
          duration: '1 hour',
          description: 'Students are introduced to Python, a powerful and versatile programming language. They learn basic coding concepts such as variables, loops, conditionals, and functions through fun, hands-on projects.'
        },
        {
          name: 'Roblox Builder',
          grades: 'Ages 8+',
          duration: '1 hour',
          description: 'From adventure maps to obstacle courses, Roblox has endless possibilities for creation. Using Roblox Studio, students will learn how to code and create worlds only limited to their imagination.'
        },
        {
          name: 'Minecraft Creator',
          grades: 'Ages 8+',
          duration: '1 hour',
          description: 'Utilizing MCreator, students will create their own mods to aid them in fortifying their bases. At the end of the semester, students will be able to show off their creations.'
        },
        {
          name: 'Immersive Game Development in Unity',
          grades: 'Ages 12+',
          duration: '1 hour',
          description: 'Join our development team and learn how to create and deploy virtual reality games using Unity. The Unity game engine is used by thousands of professional game designers.'
        },
        {
          name: 'NEW: Algorithms',
          grades: 'Ages 10+',
          duration: '1 hour',
          description: 'Learn how to break down complex problems into simple steps through games, puzzles, and coding challenges. This class builds students\' computational thinking skills.'
        }
      ]
    },
    {
      id: 'ai',
      title: 'AI & Machine Learning',
      icon: 'robot',
      color: '#ef4444',
      email: 'coding@incntr.com',
      description: 'Understand how AI works by learning to build it as a programmer.',
      levels: [
        {
          name: 'AI & Machine Learning',
          grades: 'Ages 12+',
          duration: '1 hour',
          description: 'Rather than learning how to use AI as a consumer, this introductory class will teach students how to build AI as a programmer. They\'ll train and test their own machine learning models and utilize them to solve problems. Topics include classification, regression, image recognition, LLMs, decision trees, neural networks, algorithmic bias, and more.'
        }
      ]
    },
    {
      id: 'engineering',
      title: 'Engineering',
      icon: 'cogs',
      color: '#10b981',
      email: 'engineering@incntr.com',
      description: 'Hands-on engineering projects that encourage problem solving and creativity.',
      levels: [
        {
          name: '3D Printing',
          grades: 'Ages 8+',
          duration: '1 hour',
          description: 'Students explore the world of 3D printing by designing and printing their own creations using Tinkercad. Classes focus on creativity, problem-solving, and bringing ideas to life with real 3D prints.'
        },
        {
          name: 'Drones',
          grades: 'Ages 10+',
          duration: '1 hour',
          description: 'Learn the fundamentals of drones and their real world applications. Students will practice piloting a drone manually and then try to fly it autonomously by programming it with Scratch coding.'
        },
        {
          name: 'STEM Fusion',
          grades: 'Ages 6+',
          duration: '1 hour',
          description: 'Students will be introduced to new challenges each week with hands-on projects that encourage problem solving and collaboration in an interactive learning framework.'
        },
        {
          name: 'Lego Builders',
          grades: 'Ages 5+',
          duration: '1 hour',
          description: 'Participants design and build unique LEGO creations using engineering principles and teamwork. Students develop spatial reasoning, fine motor skills, and problem-solving abilities.'
        },
        {
          name: 'Edible Experiments',
          grades: 'Ages 6+',
          duration: '1 hour',
          description: 'Mix science and snacks! Explore chemistry and physics through fun, hands-on experiments you can eat.'
        }
      ]
    },
    {
      id: 'finance',
      title: 'Financial Literacy',
      icon: 'cash-multiple',
      color: '#06b6d4',
      email: 'finance@incntr.com',
      description: 'Equip young investors with foundational understanding of stock investing and financial literacy.',
      levels: [
        {
          name: 'Young Investors',
          grades: 'Grades 4+',
          duration: '1 hour (Tuesdays 5PM-6PM)',
          description: 'The Young Investors Class is designed to equip aspiring investors with a foundational understanding of stock investing. Class Highlights: Introduction to Stocks, Stock Market Basics, Risk and Rewards, Famous Stocks, Analyzing Companies, Long-Term vs. Short-Term, Diversification in Stocks, Virtual Stock Trading, Market Trends.'
        }
      ]
    },
    {
      id: 'arts',
      title: 'Visual & Media Arts',
      icon: 'palette',
      color: '#ec4899',
      email: 'media@incntr.com',
      description: 'Express creativity through digital and traditional art forms including video, drawing, and crafts.',
      levels: [
        {
          name: 'Video Editing',
          grades: 'Ages 10+',
          duration: '1 hour',
          description: 'Students explore video editing using CapCut or Microsoft Clipchamp. They learn how to import footage, cut and trim clips, add transitions, text, music, and effects. Class projects include short videos, instructional content, and creative reels.'
        },
        {
          name: 'Wearable Art',
          grades: 'Ages 8+',
          duration: '1 hour',
          description: 'Students explore the fun of wearable art by designing and crafting their own accessories. Projects may include bracelets, earrings, necklaces, charms, or keychains using various materials and techniques.'
        },
        {
          name: '2D Art: Drawing',
          grades: 'Ages 6+',
          duration: '1 hour',
          description: 'Budding artists will be introduced to basic art techniques. Children will explore two dimensional media such as pencil, colored pencil, watercolor and acrylic paint. Students learn by following the teacher in a step-by-step method.'
        },
        {
          name: '3D Art: Sculptures',
          grades: 'Ages 6+',
          duration: '1 hour',
          description: 'Explore, learn, and create stunning three-dimensional artworks such as paper sculptures, paper mache, decoupage, origami, and more that will captivate the eyes and imagination!'
        },
        {
          name: 'Book Making',
          grades: 'Ages 10+',
          duration: '1 hour',
          description: 'An introductory to advanced course where you will be immersed in developing your own book project. If you have written a story, poem, comic strip, or want to do a coloring book, get assistance with publishing via Kindle Direct Publishing.'
        }
      ]
    },
    {
      id: 'adult-chess',
      title: 'Adult Chess',
      icon: 'chess-king',
      color: '#a855f7',
      email: 'chess@incntr.com',
      description: 'Learn the Game of Kings! Classes address strategic thinking, planning, risk management, and decision making.',
      levels: [
        {
          name: 'Adult Beginner',
          grades: 'Adults',
          duration: '1 hour',
          description: 'For adults who don\'t know how to play at all, or have very limited knowledge. Learn basic chess terms, board coordinates, algebraic notation, how to move pieces, checkmate, and all essential rules including en passant. Covers basic opening principles and the three phases of chess.'
        },
        {
          name: 'Adult Advanced Beginner',
          grades: 'Adults',
          duration: '1 hour',
          description: 'Using the Step 2 Workbook, learn more advanced strategies such as attacking techniques (including pins and discovered attacks), more advanced checkmates, and how to defend. Join the FREE Adult Chess Club every Wednesday 7-9 PM.'
        },
        {
          name: 'Adult Intermediate',
          grades: 'Adults',
          duration: '1.5 hours',
          description: 'Get tournament ready! Learn advanced strategies for openings, middle & endgame. Taught by FIDE Master Dov Gorman. Students are encouraged to play in South Jersey Chess Club open tournaments on Wednesday evenings and Sunday afternoons.'
        },
        {
          name: 'Adult Champions',
          grades: 'Adults (Expert level)',
          duration: '2 hours',
          description: 'Taught by International Master Nikoloz Managadze for serious tournament players. Students work towards becoming a Chess Master with deep middlegame strategy, identifying plans, and developing deep calculation abilities. Covers theoretical and strategic endgame play with grandmaster game examples.'
        }
      ]
    }
  ];

  const toggleProgram = (id) => {
    setExpandedProgram(expandedProgram === id ? null : id);
  };

  const goToLogin = () => {
    navigation.navigate('Login');
  };

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0']}
        style={styles.gradientBackground}
      >
        <SafeAreaView style={styles.safeArea}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => navigation.goBack()}
            >
              <Icon name="arrow-left" type="feather" color="#0f172a" size={24} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Private Lessons</Text>
            <View style={styles.headerRight} />
          </View>

          <ScrollView
            style={styles.scrollView}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Hero Section */}
            <View style={styles.heroSection}>
              <Text style={styles.heroTitle}>STEAM Programs</Text>
              <Text style={styles.heroSubtitle}>
                Expert instruction in Chess, Math, Coding, Engineering, AI, Finance, and Arts
              </Text>
              <Text style={styles.heroDescription}>
                South Jersey Innovation Center offers a wide array of programs designed for curious learners at every stage, aiming to instill a lifelong enthusiasm for knowledge, discovery, and innovation.
              </Text>
              <TouchableOpacity style={styles.registerButton} onPress={goToLogin}>
                <Text style={styles.registerButtonText}>Register for Programs</Text>
                <Icon name="arrow-right" type="feather" color="#000" size={18} />
              </TouchableOpacity>
            </View>

            {/* Programs List */}
            <View style={styles.programsSection}>
              <Text style={styles.sectionTitle}>Our Programs</Text>
              
              {programs.map((program) => (
                <View key={program.id} style={styles.programContainer}>
                  <TouchableOpacity
                    style={[styles.programHeader, { borderLeftColor: program.color }]}
                    onPress={() => toggleProgram(program.id)}
                  >
                    <View style={styles.programHeaderLeft}>
                      <View style={[styles.programIconContainer, { backgroundColor: `${program.color}20` }]}>
                        <MaterialCommunityIcons name={program.icon} color={program.color} size={32} />
                      </View>
                      <View style={styles.programInfo}>
                        <Text style={styles.programTitle}>{program.title}</Text>
                        <Text style={styles.programDescription}>{program.description}</Text>
                      </View>
                    </View>
                    <MaterialCommunityIcons 
                      name={expandedProgram === program.id ? 'chevron-up' : 'chevron-down'} 
                      color="#475569" 
                      size={24} 
                    />
                  </TouchableOpacity>

                  {expandedProgram === program.id && (
                    <View style={styles.programDetails}>
                      <View style={styles.contactInfo}>
                        <Icon name="mail" type="feather" color="#0284c7" size={16} />
                        <Text style={styles.contactEmail}>{program.email}</Text>
                      </View>
                      
                      {program.levels.map((level, index) => (
                        <View key={index} style={styles.levelCard}>
                          <Text style={styles.levelName}>{level.name}</Text>
                          <View style={styles.levelMeta}>
                            <View style={styles.levelMetaItem}>
                              <Icon name="users" type="feather" color="#64748b" size={14} />
                              <Text style={styles.levelMetaText}>{level.grades}</Text>
                            </View>
                            <View style={styles.levelMetaItem}>
                              <Icon name="clock" type="feather" color="#64748b" size={14} />
                              <Text style={styles.levelMetaText}>{level.duration}</Text>
                            </View>
                          </View>
                          <Text style={styles.levelDescription}>{level.description}</Text>
                        </View>
                      ))}

                      <TouchableOpacity 
                        style={[styles.enrollButton, { backgroundColor: program.color }]}
                        onPress={goToLogin}
                      >
                        <Text style={styles.enrollButtonText}>Enroll Now</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              ))}
            </View>

            {/* Contact Section */}
            <View style={styles.contactSection}>
              <Text style={styles.contactTitle}>Questions?</Text>
              <Text style={styles.contactText}>
                Contact us to schedule a placement test or skill evaluation
              </Text>
              <View style={styles.contactDetails}>
                <TouchableOpacity 
                  style={styles.contactButton}
                  onPress={() => Linking.openURL('tel:8567242496')}
                >
                  <Icon name="phone" type="feather" color="#0284c7" size={20} />
                  <Text style={styles.contactButtonText}>(856) 724-2496</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.contactButton}
                  onPress={() => Linking.openURL('mailto:info@incntr.com')}
                >
                  <Icon name="mail" type="feather" color="#0284c7" size={20} />
                  <Text style={styles.contactButtonText}>info@incntr.com</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.addressText}>
                498 Kings Hwy N Suite 102, Cherry Hill, NJ 08034
              </Text>
            </View>

          </ScrollView>
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  gradientBackground: {
    flex: 1,
    ...(Platform.OS === 'web' && {
      minHeight: '100vh',
    }),
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Platform.OS === 'web' ? 60 : 20,
    paddingVertical: Platform.OS === 'web' ? 24 : 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: '#0f172a',
    fontSize: Platform.OS === 'web' ? 24 : 18,
    fontWeight: 'bold',
  },
  headerRight: {
    width: 44,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: Platform.OS === 'web' ? 80 : 40,
  },
  
  // Hero Section
  heroSection: {
    paddingHorizontal: Platform.OS === 'web' ? 100 : 20,
    paddingTop: Platform.OS === 'web' ? 80 : 40,
    paddingBottom: Platform.OS === 'web' ? 80 : 40,
    alignItems: Platform.OS === 'web' ? 'center' : 'flex-start',
  },
  heroTitle: {
    color: '#0f172a',
    fontSize: Platform.OS === 'web' ? 56 : 32,
    fontWeight: 'bold',
    marginBottom: 16,
    textAlign: Platform.OS === 'web' ? 'center' : 'left',
  },
  heroSubtitle: {
    color: '#0284c7',
    fontSize: Platform.OS === 'web' ? 20 : 16,
    fontWeight: '600',
    marginBottom: 24,
    textAlign: Platform.OS === 'web' ? 'center' : 'left',
  },
  heroDescription: {
    color: '#475569',
    fontSize: Platform.OS === 'web' ? 18 : 14,
    lineHeight: Platform.OS === 'web' ? 28 : 22,
    maxWidth: 800,
    textAlign: Platform.OS === 'web' ? 'center' : 'left',
    marginBottom: 32,
  },
  registerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0284c7',
    paddingHorizontal: Platform.OS === 'web' ? 32 : 24,
    paddingVertical: Platform.OS === 'web' ? 16 : 14,
    gap: 12,
  },
  registerButtonText: {
    color: '#000',
    fontSize: Platform.OS === 'web' ? 16 : 14,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },

  // Programs Section
  programsSection: {
    paddingHorizontal: Platform.OS === 'web' ? 100 : 20,
    paddingVertical: Platform.OS === 'web' ? 60 : 30,
  },
  sectionTitle: {
    color: '#0f172a',
    fontSize: Platform.OS === 'web' ? 36 : 24,
    fontWeight: 'bold',
    marginBottom: Platform.OS === 'web' ? 40 : 24,
  },
  programContainer: {
    marginBottom: Platform.OS === 'web' ? 20 : 16,
  },
  programHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    padding: Platform.OS === 'web' ? 24 : 16,
    borderLeftWidth: 4,
  },
  programHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: Platform.OS === 'web' ? 20 : 12,
  },
  programIconContainer: {
    width: Platform.OS === 'web' ? 56 : 48,
    height: Platform.OS === 'web' ? 56 : 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  programInfo: {
    flex: 1,
  },
  programTitle: {
    color: '#0f172a',
    fontSize: Platform.OS === 'web' ? 20 : 16,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  programDescription: {
    color: '#475569',
    fontSize: Platform.OS === 'web' ? 14 : 12,
  },
  programDetails: {
    backgroundColor: '#f8fafc',
    padding: Platform.OS === 'web' ? 24 : 16,
    borderLeftWidth: 4,
    borderLeftColor: '#e2e8f0',
  },
  contactInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  contactEmail: {
    color: '#0284c7',
    fontSize: 14,
  },
  levelCard: {
    backgroundColor: '#ffffff',
    padding: Platform.OS === 'web' ? 20 : 16,
    marginBottom: 12,
    borderRadius: 8,
  },
  levelName: {
    color: '#0f172a',
    fontSize: Platform.OS === 'web' ? 18 : 16,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  levelMeta: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 12,
  },
  levelMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  levelMetaText: {
    color: '#64748b',
    fontSize: 13,
  },
  levelDescription: {
    color: '#475569',
    fontSize: Platform.OS === 'web' ? 14 : 13,
    lineHeight: Platform.OS === 'web' ? 22 : 20,
  },
  enrollButton: {
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 12,
  },
  enrollButtonText: {
    color: '#000',
    fontSize: 14,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },

  // Contact Section
  contactSection: {
    backgroundColor: '#ffffff',
    marginHorizontal: Platform.OS === 'web' ? 100 : 20,
    padding: Platform.OS === 'web' ? 48 : 24,
    alignItems: 'center',
    marginTop: Platform.OS === 'web' ? 40 : 20,
  },
  contactTitle: {
    color: '#0f172a',
    fontSize: Platform.OS === 'web' ? 28 : 22,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  contactText: {
    color: '#475569',
    fontSize: Platform.OS === 'web' ? 16 : 14,
    textAlign: 'center',
    marginBottom: 24,
  },
  contactDetails: {
    flexDirection: Platform.OS === 'web' ? 'row' : 'column',
    gap: 16,
    marginBottom: 24,
  },
  contactButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(0, 212, 255, 0.1)',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.3)',
  },
  contactButtonText: {
    color: '#0284c7',
    fontSize: 14,
    fontWeight: '600',
  },
  addressText: {
    color: '#64748b',
    fontSize: 14,
    textAlign: 'center',
  },
});

export default PrivateLessonsScreen;
