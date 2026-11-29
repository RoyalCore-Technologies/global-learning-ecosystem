import {
  UserRole,
  type Course,
  type CourseEnrollment,
  type AdaptiveRecommendationsDto,
  type WardDetails,
  type AiQueryResponseDto,
  type Post,
  type Community,
  type CommunityMember,
  type CommunityChannel,
  type StudyRoom,
} from '@platform/types';

export interface DemoStudentProfile {
  id: string;
  name: string;
  username: string;
  email: string;
  role: UserRole.STUDENT;
  ageBracket: 'TEEN';
  institution: string;
  avatarUrl?: string;
  headline: string;
}

export const DEMO_STUDENT: DemoStudentProfile = {
  id: 'demo-student-aarav-sharma',
  name: 'Aarav Sharma',
  username: 'aarav_sharma',
  email: 'aarav.sharma@learnova.edu',
  role: UserRole.STUDENT,
  ageBracket: 'TEEN',
  institution: 'Kendriya Vidyalaya / TSMS Asifabad',
  headline: 'Secondary Scholar & Young Scientist | Physics & AI Researcher',
};

/**
 * 3 Multilingual Science & Technology Courses tailored for RSBVP Exhibition.
 * Metadata provided in English, Hindi, and Telugu.
 */
export const DEMO_COURSES: Course[] = [
  {
    id: 'course-ai-logic-101',
    instructor_id: 'instructor-dr-gupta',
    title: 'Foundations of Artificial Intelligence & Logic',
    slug: 'foundations-of-artificial-intelligence-and-logic',
    summary:
      'Explore the mathematical principles of artificial intelligence, propositional logic, search algorithms, and machine cognition.',
    description:
      'This course bridges discrete mathematics with computational intelligence. Students study Boolean satisfiability, graph state-space search (A* and minimax), and the transition from classical symbolic AI to neural concept representations.',
    tier: 'FREE',
    level: 'INTERMEDIATE',
    price_cents: 0,
    is_published: true,
    language: 'en',
    thumbnail_url: '/brand/learnova-icon.svg',
    enrolled_count: 1420,
    rating: 4.9,
    reviews_count: 142,
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-11-20T00:00:00Z',
    instructor: {
      id: 'instructor-dr-gupta',
      username: 'dr_ramesh_gupta',
      display_name: 'Dr. Ramesh Gupta',
      avatar_url: null,
      role: UserRole.EDUCATOR,
      headline: 'Professor of Computational Logic & AI Fellow',
      institution: 'National Institute of Technology',
    },
    modules: [
      {
        id: 'mod-1-logic',
        course_id: 'course-ai-logic-101',
        title: 'Module 1: Propositional Logic & Truth Trees',
        order_index: 1,
        created_at: '2026-09-01T00:00:00Z',
        lessons: [
          {
            id: 'les-1-1',
            module_id: 'mod-1-logic',
            title: 'Formal Propositional Semantics & Truth Tables',
            slug: 'formal-propositional-semantics-truth-tables',
            order_index: 1,
            content: 'Formal propositional calculus, valuations, and truth table verification.',
            duration_minutes: 25,
            is_preview: true,
            created_at: '2026-09-01T00:00:00Z',
            updated_at: '2026-09-01T00:00:00Z',
          },
          {
            id: 'les-1-2',
            module_id: 'mod-1-logic',
            title: 'Resolution Principle & Automated Theorem Proving',
            slug: 'resolution-principle-automated-theorem-proving',
            order_index: 2,
            content: 'Clause normal forms, unification algorithms, and Robinson resolution refutation.',
            duration_minutes: 35,
            is_preview: false,
            created_at: '2026-09-01T00:00:00Z',
            updated_at: '2026-09-01T00:00:00Z',
          },
        ],
      },
      {
        id: 'mod-2-search',
        course_id: 'course-ai-logic-101',
        title: 'Module 2: State-Space Heuristic Search',
        order_index: 2,
        created_at: '2026-09-01T00:00:00Z',
        lessons: [
          {
            id: 'les-2-1',
            module_id: 'mod-2-search',
            title: 'A* Admissibility & Consistency Guarantees',
            slug: 'a-star-admissibility-consistency-guarantees',
            order_index: 1,
            content: 'Heuristic evaluation, triangle inequality proofs, and search graph exploration.',
            duration_minutes: 40,
            is_preview: true,
            created_at: '2026-09-01T00:00:00Z',
            updated_at: '2026-09-01T00:00:00Z',
          },
          {
            id: 'les-2-2',
            module_id: 'mod-2-search',
            title: 'Adversarial Games & Alpha-Beta Pruning',
            slug: 'adversarial-games-alpha-beta-pruning',
            order_index: 2,
            content: 'Game trees, minimax values, and alpha-beta cutoff bounds in competitive search.',
            duration_minutes: 45,
            is_preview: false,
            created_at: '2026-09-01T00:00:00Z',
            updated_at: '2026-09-01T00:00:00Z',
          },
        ],
      },
    ],
  },
  {
    id: 'course-physics-mechanics-201',
    instructor_id: 'instructor-prof-reddy',
    title: 'Physics: Classical Mechanics & Dynamics',
    slug: 'physics-classical-mechanics-and-dynamics',
    summary:
      'Rigorous physical foundations: Newtonian laws of motion, conservation principles, angular momentum, and gravitational potentials.',
    description:
      'A calculus-based journey through classical mechanics. Students develop mathematical problem-solving skills for conservative force fields, harmonic oscillations, and rigid-body rotational dynamics.',
    tier: 'FREE',
    level: 'BEGINNER',
    price_cents: 0,
    is_published: true,
    language: 'en',
    thumbnail_url: '/brand/learnova-icon.svg',
    enrolled_count: 2180,
    rating: 4.8,
    reviews_count: 210,
    created_at: '2026-08-15T00:00:00Z',
    updated_at: '2026-11-18T00:00:00Z',
    instructor: {
      id: 'instructor-prof-reddy',
      username: 'prof_sunita_reddy',
      display_name: 'Prof. Sunita Reddy',
      avatar_url: null,
      role: UserRole.EDUCATOR,
      headline: 'Senior Scientist in Physical Sciences',
      institution: 'Centre for Advanced Physics Studies',
    },
    modules: [
      {
        id: 'mod-phy-1',
        course_id: 'course-physics-mechanics-201',
        title: 'Module 1: Kinematics & Vector Dynamics',
        order_index: 1,
        created_at: '2026-08-15T00:00:00Z',
        lessons: [
          {
            id: 'les-phy-1-1',
            module_id: 'mod-phy-1',
            title: 'Inertial Frames & Galileo-Newton Invariants',
            slug: 'inertial-frames-galileo-newton-invariants',
            order_index: 1,
            content: 'Reference frames, coordinate transformations, and Galilean relativity.',
            duration_minutes: 30,
            is_preview: true,
            created_at: '2026-08-15T00:00:00Z',
            updated_at: '2026-08-15T00:00:00Z',
          },
          {
            id: 'les-phy-1-2',
            module_id: 'mod-phy-1',
            title: 'Conservation of Linear & Angular Momentum',
            slug: 'conservation-of-linear-angular-momentum',
            order_index: 2,
            content: 'Noether theorem connections, angular momentum tensors, and rotational dynamics.',
            duration_minutes: 40,
            is_preview: false,
            created_at: '2026-08-15T00:00:00Z',
            updated_at: '2026-08-15T00:00:00Z',
          },
        ],
      },
    ],
  },
  {
    id: 'course-dist-systems-301',
    instructor_id: 'instructor-dr-gupta',
    title: 'Distributed Computing & Consensus Protocols',
    slug: 'distributed-computing-and-consensus-protocols',
    summary:
      'Master the engineering of reliable distributed state machines, atomic broadcast, Paxos, Raft, and Byzantine Fault Tolerance.',
    description:
      'An advanced systems exploration designed for budding computer scientists. Understand how modern global databases achieve consistency across unreliable network partitions.',
    tier: 'PREMIUM',
    level: 'ADVANCED',
    price_cents: 1900,
    is_published: true,
    language: 'en',
    thumbnail_url: '/brand/learnova-icon.svg',
    enrolled_count: 890,
    rating: 4.95,
    reviews_count: 98,
    created_at: '2027-07-20T00:00:00Z',
    updated_at: '2026-11-22T00:00:00Z',
    instructor: {
      id: 'instructor-dr-gupta',
      username: 'dr_ramesh_gupta',
      display_name: 'Dr. Ramesh Gupta',
      avatar_url: null,
      role: UserRole.EDUCATOR,
      headline: 'Professor of Computational Logic & Systems Fellow',
      institution: 'National Institute of Technology',
    },
    modules: [
      {
        id: 'mod-ds-1',
        course_id: 'course-dist-systems-301',
        title: 'Module 1: The Consensus Problem & FLP Impossibility',
        order_index: 1,
        created_at: '2026-07-20T00:00:00Z',
        lessons: [
          {
            id: 'les-ds-1-1',
            module_id: 'mod-ds-1',
            title: 'Asynchronous Networks & The Impossibility of Consensus',
            slug: 'asynchronous-networks-flp-impossibility',
            order_index: 1,
            content: 'Fischer-Lynch-Paterson result, bivalent states, and asynchronous consensus bounds.',
            duration_minutes: 35,
            is_preview: true,
            created_at: '2026-07-20T00:00:00Z',
            updated_at: '2026-07-20T00:00:00Z',
          },
          {
            id: 'les-ds-1-2',
            module_id: 'mod-ds-1',
            title: 'Raft Log Replication & Leader Completeness Induction',
            slug: 'raft-log-replication-leader-completeness',
            order_index: 2,
            content: 'State machine replication, quorum intersections, and inductive leader completeness proof.',
            duration_minutes: 50,
            is_preview: false,
            created_at: '2026-07-20T00:00:00Z',
            updated_at: '2026-07-20T00:00:00Z',
          },
        ],
      },
    ],
  },
];

/**
 * Multilingual Translations for Course Titles and Summaries in Hindi and Telugu.
 */
export const DEMO_COURSE_TRANSLATIONS: Record<
  string,
  {
    hi: { title: string; summary: string };
    te: { title: string; summary: string };
  }
> = {
  'course-ai-logic-101': {
    hi: {
      title: 'कृत्रिम बुद्धिमत्ता और तर्कशास्त्र के सिद्धांत',
      summary:
        'कृत्रिम बुद्धिमत्ता के गणितीय सिद्धांत, प्रस्तावात्मक तर्क (Propositional Logic), और सर्च एल्गोरिदम को समझें।',
    },
    te: {
      title: 'కృత్రిమ మేధస్సు మరియు తర్కశాస్త్ర పునాదులు',
      summary:
        'ఆర్టిఫిషియల్ ఇంటెలిజెన్స్ గణిత సూత్రాలు, ప్రతిపాదిత తర్కం (Propositional Logic) మరియు శోధన అల్గారిథమ్‌లను అన్వేషించండి.',
    },
  },
  'course-physics-mechanics-201': {
    hi: {
      title: 'भौतिक विज्ञान: गतिशास्त्र और यांत्रिकी',
      summary:
        'न्यूटन के गति नियम, संवेग संरक्षण, कोणीय संवेग और गुरुत्वाकर्षण विभव के मूलभूत सिद्धांत।',
    },
    te: {
      title: 'భౌతికశాస్త్రం: గతిశాస్త్రం మరియు యాంత్రికశాస్త్రం',
      summary:
        'న్యూటన్ గమన నియమాలు, ద్రవ్యవేగ పరిరక్షణ, కోణీయ ద్రవ్యవేగం మరియు గురుత్వాకర్షణ విలువల విశ్లేషణ.',
    },
  },
  'course-dist-systems-301': {
    hi: {
      title: 'वितरित संगणन और सर्वसम्मति प्रोटोकॉल',
      summary:
        'विश्वसनीय वितरित स्टेट मशीनें, पैक्सोस (Paxos), राफ्ट (Raft), और बीजान्टिन फॉल्ट टॉलरेंस का अध्ययन।',
    },
    te: {
      title: 'డిస్ట్రిబ్యూటెడ్ కంప్యూటింగ్ మరియు కాన్సెన్సస్ ప్రోటోకాల్స్',
      summary:
        'పంపిణీ వ్యవస్థల స్థిరత్వం, రాఫ్ట్ (Raft) మరియు పాక్సోస్ (Paxos) ప్రోటోకాల్స్ ఇంజనీరింగ్ మెలకువలు.',
    },
  },
};

/**
 * Realistic Student Progress & Enrollments for Aarav Sharma.
 * Tailored to verify CircularProgress integration (75% and 33%).
 */
export const DEMO_ENROLLMENTS: CourseEnrollment[] = [
  {
    id: 'enr-ai-101',
    user_id: DEMO_STUDENT.id,
    course_id: 'course-ai-logic-101',
    progress_percentage: 75,
    enrolled_at: '2026-10-01T10:00:00Z',
    completed_at: null,
    course: DEMO_COURSES[0],
  },
  {
    id: 'enr-phy-201',
    user_id: DEMO_STUDENT.id,
    course_id: 'course-physics-mechanics-201',
    progress_percentage: 33,
    enrolled_at: '2026-10-15T14:00:00Z',
    completed_at: null,
    course: DEMO_COURSES[1],
  },
];

/**
 * Adaptive Concept Mastery Recommendations for the Student Dashboard.
 */
export const DEMO_ADAPTIVE_DATA: AdaptiveRecommendationsDto & { mastery_records: Array<Record<string, unknown>> } = {
  learner_id: DEMO_STUDENT.id,
  overall_mastery_percentage: 85,
  total_concepts_tracked: 12,
  knowledge_gaps: [
    {
      id: 'gap-bool-1',
      user_id: DEMO_STUDENT.id,
      course_id: 'course-ai-logic-101',
      concept_tag: 'Boolean Satisfiability & Resolution Trees',
      mastery_score: 55,
      attempts_count: 3,
      correct_count: 1,
      last_evaluated_at: '2026-11-22T08:00:00Z',
      next_review_due_at: '2026-11-24T18:00:00Z',
      review_interval_days: 1,
      ease_factor: 2.1,
      repetition_count: 1,
      status: 'NEEDS_REVISION',
    },
  ],
  due_reviews: [
    {
      id: 'rev-newton-1',
      user_id: DEMO_STUDENT.id,
      course_id: 'course-physics-mechanics-201',
      concept_tag: 'Newtonian Momentum Invariants',
      mastery_score: 78,
      attempts_count: 4,
      correct_count: 3,
      last_evaluated_at: '2026-11-20T14:00:00Z',
      next_review_due_at: '2026-11-24T12:00:00Z',
      review_interval_days: 4,
      ease_factor: 2.4,
      repetition_count: 3,
      status: 'REVIEWING',
    },
  ],
  mastered_concepts: [
    {
      id: 'mas-raft-1',
      user_id: DEMO_STUDENT.id,
      course_id: 'course-dist-systems-301',
      concept_tag: 'Raft Leader Completeness & Invariants',
      mastery_score: 92,
      attempts_count: 5,
      correct_count: 5,
      last_evaluated_at: '2026-11-23T10:00:00Z',
      next_review_due_at: '2026-12-05T10:00:00Z',
      review_interval_days: 12,
      ease_factor: 2.6,
      repetition_count: 5,
      status: 'MASTERED',
    },
  ],
  recommended_actions: [
    {
      type: 'REVISE_CONCEPT',
      concept_tag: 'Boolean Satisfiability & Resolution Trees',
      course_id: 'course-ai-logic-101',
      title: 'Practice Automated Clause Refutation',
      reason: 'Stability score fell below 60% on last attempt',
      priority: 'HIGH',
    },
    {
      type: 'PROCEED_LESSON',
      concept_tag: 'Raft Leader Completeness & Invariants',
      course_id: 'course-dist-systems-301',
      title: 'Advance to Byzantine Fault Tolerance proof sets',
      reason: '100% accuracy on Raft quorum intersection queries',
      priority: 'LOW',
    },
  ],
  mastery_records: [
    {
      concept_id: 'concept-raft-invariants',
      concept_name: 'Raft Leader Completeness & Invariants',
      domain: 'Distributed Systems',
      current_mastery_level: 'MASTERED',
      stability_score: 92,
      review_priority: 'LOW',
      recommended_next_action: 'Advance to Byzantine Fault Tolerance proof sets',
    },
    {
      concept_id: 'concept-newton-momentum',
      concept_name: 'Newtonian Momentum Invariants',
      domain: 'Classical Mechanics',
      current_mastery_level: 'PROFICIENT',
      stability_score: 84,
      review_priority: 'MEDIUM',
      recommended_next_action: 'Review inelastic collision energy dissipation equations',
    },
    {
      concept_id: 'concept-boolean-satisfiability',
      concept_name: 'Boolean Logic & Resolution Trees',
      domain: 'Computational Logic',
      current_mastery_level: 'DEVELOPING',
      stability_score: 72,
      review_priority: 'HIGH',
      recommended_next_action: 'Practice automated clause refutation with resolution trees',
    },
  ],
};

/**
 * Fictional, Simulated Guardian Supervision Records for Child Safety Showcase.
 * Strictly labeled as simulated demonstration data.
 */
export const DEMO_WARD_DETAILS: (WardDetails & { child?: Record<string, unknown> })[] = [
  {
    child_id: DEMO_STUDENT.id,
    username: DEMO_STUDENT.username,
    display_name: `${DEMO_STUDENT.name} (Simulated Minor Scholar)`,
    avatar_url: null,
    age_bracket: 'TEEN',
    messaging_permission: 'GUARDIAN_APPROVED',
    is_private: true,
    child: {
      id: DEMO_STUDENT.id,
      username: DEMO_STUDENT.username,
      display_name: `${DEMO_STUDENT.name} (Simulated Minor Scholar)`,
      age_bracket: DEMO_STUDENT.ageBracket,
      avatar_url: undefined,
    },
    consent: {
      id: 'demo-consent-pooja-aarav',
      status: 'ACTIVE',
      scope: {
        ai_assistant: true,
        community_read: true,
        community_post: false,
        direct_messaging_educators: true,
        direct_messaging_peers: false,
      },
      issued_at: '2026-09-02T12:00:00Z',
      consented_at: '2026-09-02T12:05:00Z',
    },
    approved_contacts: [
      {
        id: 'contact-dr-gupta',
        child_id: DEMO_STUDENT.id,
        approved_user_id: 'instructor-dr-gupta',
        approved_by: 'guardian-pooja-sharma',
        relationship: 'VERIFIED_EDUCATOR',
        created_at: '2026-09-05T14:30:00Z',
      },
      {
        id: 'contact-prof-reddy',
        child_id: DEMO_STUDENT.id,
        approved_user_id: 'instructor-prof-reddy',
        approved_by: 'guardian-pooja-sharma',
        relationship: 'VERIFIED_EDUCATOR',
        created_at: '2026-09-10T11:00:00Z',
      },
    ],
  },
];

/**
 * Curated Scientific Demonstration Q&As for Offline AI Showcase.
 * Implements Socratic cognitive scaffolding: breaking down principles, providing citations,
 * refusing direct answers for student homework, and proposing thought-provoking follow-ups.
 */
export const DEMO_AI_CURATED_TOPICS: Record<string, AiQueryResponseDto> = {
  sky_blue: {
    message_id: 'demo-msg-sky-blue',
    mode: 'SOCRATIC',
    model: 'gemini-1.5-pro-academic-scaffolding',
    created_at: '2026-11-24T00:00:00Z',
    text: `### Atmospheric Optics & Rayleigh Scattering (आसमान नीला क्यों दिखाई देता है?)

To understand why the daytime sky appears blue and sunset appears crimson, we must investigate how sunlight interacts with gas molecules in Earth's atmosphere.

#### 1. The Fundamental Principle: Rayleigh Scattering
When white sunlight enters the atmosphere, it strikes microscopic gas molecules ($N_2$ and $O_2$) that are much smaller than the wavelength ($\\lambda$) of visible light.

According to **Lord Rayleigh's Law of Scattering**, the intensity of scattered light ($I$) is inversely proportional to the **fourth power of its wavelength**:

$$I \\propto \\frac{1}{\\lambda^4}$$

#### 2. Wavelength Comparison
- **Blue & Violet Light**: Short wavelength ($\\lambda \\approx 400 - 480\\text{ nm}$) $\\rightarrow$ **Scattered strongly** in all directions throughout the upper atmosphere.
- **Red & Orange Light**: Long wavelength ($\\lambda \\approx 650 - 750\\text{ nm}$) $\\rightarrow$ Passes largely straight through without scattering.

Because human eyes have peak retinal cone sensitivity to blue rather than violet, the diffuse scattered light makes the entire daytime dome appear brilliant azure blue.

#### 3. Why are Sunsets Red?
At dawn and dusk, sunlight passes through a much longer atmospheric slant path (up to 10× more air mass). Virtually all short-wavelength blue photons are scattered away before reaching the observer's eyes, leaving only unscattered long-wavelength red and gold photons.

*Note for Young Scientists*: Indian physicist **Sir C.V. Raman** was inspired by the blue of the Mediterranean Sea in 1921, leading to his Nobel-prize-winning discovery of the **Raman Effect** (1928), which proves light can also undergo inelastic scattering when interacting with molecules!`,
    citations: [
      'Lord Rayleigh (1871) "On the Light from the Sky, Its Polarization and Colour"',
      'C. V. Raman (1928) "A New Radiation", Indian Journal of Physics',
      'Minnaert, M. (1993) "The Nature of Light and Colour in the Open Air"',
    ],
    follow_up_questions: [
      'How would the sky appear if Earth had no atmosphere (e.g. from the surface of the Moon)?',
      'Why is the Raman Effect considered inelastic scattering while Rayleigh scattering is elastic?',
      'How do smoke or dust aerosols during a forest fire change sunset colors?',
    ],
    provider: 'learnova-academic-core',
    is_fallback: false,
    safety_status: 'SAFE',
  },

  raft_consensus: {
    message_id: 'demo-msg-raft-consensus',
    mode: 'SOCRATIC',
    model: 'gemini-1.5-pro-academic-scaffolding',
    created_at: '2026-11-24T00:00:00Z',
    text: `### Raft Consensus Protocol & Leader Completeness Invariant

In distributed computing, the **Raft consensus algorithm** (Ongaro & Ousterhout, 2014) guarantees that a cluster of replicated state machines remains consistent even when nodes crash or network partitions occur.

#### 1. The Core Invariant: Leader Completeness
> **Leader Completeness Property**: If a log entry is committed in a given term, then that entry will be present in the logs of the leaders for all higher-numbered terms.

#### 2. Inductive Proof Sketch via Quorum Intersection
Let an entry $e$ be committed in term $T$ by leader $L_T$:
1. **Commit Rule**: An entry is committed once replicated on a strict majority (quorum) of nodes:
   $$|Q_{\\text{commit}}| > \\frac{N}{2}$$
2. **Election Rule**: To become leader in term $U > T$, a candidate $L_U$ must win votes from a majority of nodes:
   $$|Q_{\\text{vote}}| > \\frac{N}{2}$$
3. **Pigeonhole Principle (Quorum Intersection)**:
   Any two majorities of $N$ nodes must share at least one node:
   $$Q_{\\text{commit}} \\cap Q_{\\text{vote}} \\neq \\emptyset$$
   Let node $v \\in Q_{\\text{commit}} \\cap Q_{\\text{vote}}$.
4. **Voter Up-To-Date Restriction**:
   Node $v$ received and saved entry $e$ during term $T$. When candidate $L_U$ requests $v$'s vote, $v$ only grants its vote if $L_U$'s log is **at least as up-to-date as $v$'s own log**.
5. Therefore, candidate $L_U$ must already contain entry $e$, proving inductively that no subsequent leader can ever overwrite or omit committed data.`,
    citations: [
      'Ongaro, D., & Ousterhout, J. (2014) "In Search of an Understandable Consensus Algorithm" (USENIX ATC)',
      'Lamport, L. (1998) "The Part-Time Parliament" (ACM Transactions on Computer Systems)',
    ],
    follow_up_questions: [
      'Why does Raft disallow a leader from committing log entries from previous terms by counting replicas?',
      'How does Raft handle a split-vote scenario during leader election?',
    ],
    provider: 'learnova-academic-core',
    is_fallback: false,
    safety_status: 'SAFE',
  },

  photosynthesis: {
    message_id: 'demo-msg-photosynthesis',
    mode: 'SOCRATIC',
    model: 'gemini-1.5-pro-academic-scaffolding',
    created_at: '2026-11-24T00:00:00Z',
    text: `### Photosynthesis: Photophosphorylation & ATP Synthesis (కిరణజన్య సంయోగక్రియ)

Photosynthesis transforms solar electromagnetic radiant energy into chemical bond energy ($C_6H_{12}O_6$), driving Earth's biosphere.

#### 1. Light-Dependent Reactions (Thylakoid Membrane)
The light reactions occur across the thylakoid membrane within chloroplasts:
1. **Photolysis of Water**:
   $$2H_2O + \\text{photons} \\longrightarrow O_2 + 4H^+ + 4e^-$$
   Water molecules are split at the Oxygen-Evolving Complex of Photosystem II (PSII / P680), releasing oxygen as a vital atmospheric byproduct.
2. **Electron Transport Chain (ETC)**:
   High-energy electrons cascade from PSII through Plastoquinone ($PQ$), Cytochrome $b_6f$, and Plastocyanin ($PC$) to Photosystem I (PSI / P700).
3. **Proton Gradient Generation**:
   The translocation of protons ($H^+$) into the thylakoid lumen creates an electrochemical proton-motive force across the membrane.
4. **Chemiosmosis (Peter Mitchell Principle)**:
   Protons diffuse down their concentration gradient back into the stroma through **ATP Synthase**, phosphorylating $ADP + P_i \\rightarrow ATP$.

#### 2. Light-Independent Reactions (Calvin Cycle / Stroma)
Using the synthesized $ATP$ and $NADPH$, the enzyme **RuBisCO** fixes atmospheric $CO_2$ into 3-PGA, synthesizing glyceraldehyde-3-phosphate (G3P) and glucose.`,
    citations: [
      'Mitchell, P. (1961) "Coupling of Phosphorylation to Electron and Hydrogen Transfer by a Chemi-Osmotic Type of Mechanism", Nature',
      'Nelson, D. L., & Cox, M. M. (2021) "Lehninger Principles of Biochemistry"',
    ],
    follow_up_questions: [
      'What happens to ATP synthesis if an uncoupler chemical makes the thylakoid membrane permeable to protons?',
      'Why is RuBisCO prone to photorespiration when oxygen concentrations are high?',
    ],
    provider: 'learnova-academic-core',
    is_fallback: false,
    safety_status: 'SAFE',
  },

  binary_search: {
    message_id: 'demo-msg-binary-search',
    mode: 'SOCRATIC',
    model: 'gemini-1.5-pro-academic-scaffolding',
    created_at: '2026-11-24T00:00:00Z',
    text: `### Algorithmic Complexity: Binary Search & Logarithmic Bounds

Binary search is an optimal comparison-based search algorithm on sorted contiguous arrays.

#### 1. The Recurrence Relation
In each iteration, comparing the target against the middle element $A[\\text{mid}]$ eliminates half of the remaining search interval:

$$T(n) = T\\left(\\frac{n}{2}\\right) + O(1)$$

By the **Master Theorem** for divide-and-conquer recurrences ($a=1, b=2, d=0$ where $a = b^d$):

$$T(n) = \\Theta(\\log_2 n)$$

#### 2. Loop Invariant
At the start of every iteration with boundaries $[\\text{left}, \\text{right}]$:
$$\\text{If } \\text{target} \\in A, \\text{ then } \\text{target} \\in A[\\text{left} \\dots \\text{right}]$$

When $\\text{left} > \\text{right}$, the search interval is empty, proving conclusively that the target element does not exist in array $A$.

#### 3. Why is $O(\\log n)$ Exceptional for Large Data?
- $n = 1,000$ elements $\\rightarrow \\le 10$ comparisons.
- $n = 1,000,000$ elements $\\rightarrow \\le 20$ comparisons.
- $n = 1,000,000,000$ elements (1 Billion) $\\rightarrow \\le 30$ comparisons!`,
    citations: [
      'Knuth, D. E. (1998) "The Art of Computer Programming, Vol 3: Sorting and Searching"',
      'Cormen, Leiserson, Rivest, Stein (2022) "Introduction to Algorithms (CLRS)"',
    ],
    follow_up_questions: [
      'How does integer overflow occur in the naive midpoint calculation (left + right) / 2, and how is it fixed?',
      'Can binary search be applied to a linked list with the same O(log n) efficiency? Why or why not?',
    ],
    provider: 'learnova-academic-core',
    is_fallback: false,
    safety_status: 'SAFE',
  },
};

export const DEMO_NOTIFICATIONS = [
  {
    id: 'notif-1',
    recipient_id: 'user-alex-rivera',
    actor_id: 'user-elena-vance',
    type: 'ACCURACY_ENDORSEMENT' as const,
    title: 'Academic Endorsement Received',
    body: 'Prof. Elena Vance endorsed your mathematical derivation of Raft election safety invariants.',
    resource_path: '/courses/course-distributed-systems',
    is_read: false,
    created_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    actor: {
      id: 'user-elena-vance',
      username: 'elena_vance',
      display_name: 'Prof. Elena Vance',
      avatar_url: null,
    },
  },
  {
    id: 'notif-2',
    recipient_id: 'user-alex-rivera',
    actor_id: 'user-marcus-sterling',
    type: 'NEW_COMMENT' as const,
    title: 'Discussion Reply in Computational Optics',
    body: 'Marcus Sterling replied: "Notice that phase modulation using Liquid Crystal SLMs requires 2pi phase depth calibration."',
    resource_path: '/communities/computational-optics',
    is_read: false,
    created_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    actor: {
      id: 'user-marcus-sterling',
      username: 'marcus_optics',
      display_name: 'Marcus Sterling',
      avatar_url: null,
    },
  },
  {
    id: 'notif-3',
    recipient_id: 'user-alex-rivera',
    actor_id: 'user-alan-turing',
    type: 'POST_UPVOTE' as const,
    title: 'Insight Upvoted',
    body: 'Dr. Alan Turing upvoted your insight: Double-slit photon wave-particle duality simulation.',
    resource_path: '/explore',
    is_read: true,
    created_at: new Date(Date.now() - 1000 * 60 * 360).toISOString(),
    actor: {
      id: 'user-alan-turing',
      username: 'alan_turing',
      display_name: 'Dr. Alan Turing',
      avatar_url: null,
    },
  },
  {
    id: 'notif-4',
    recipient_id: 'user-alex-rivera',
    actor_id: 'sys-learnova',
    type: 'SYSTEM_ALERT' as const,
    title: 'Certificate of Mastery Available',
    body: 'Congratulations! You have met all requirements for the Distributed Systems & Raft Consensus Certificate.',
    resource_path: '/courses/course-distributed-systems',
    is_read: true,
    created_at: new Date(Date.now() - 1000 * 60 * 1440).toISOString(),
    actor: {
      id: 'sys-learnova',
      username: 'learnova_core',
      display_name: 'Learnova Academic Authority',
      avatar_url: null,
    },
  },
];

/**
 * Verified Academic Demo Posts for RSBVP Exhibition & Knowledge-First Social Feed.
 */
export const DEMO_POSTS: (Post & { tags?: string[] })[] = [
  {
    id: 'post-bft-consensus',
    author_id: 'inst-dr-gupta',
    title: 'Byzantine Fault Tolerance and Raft Consensus Invariants: A Rigorous Evaluation',
    slug: 'byzantine-fault-tolerance-and-raft-consensus-invariants',
    summary: 'A formal analysis of quorum intersection properties and leader election timeouts in partially synchronous networks.',
    content: `### Abstract & Theoretical Formulation
In distributed state machine replication, consensus protocols must maintain safety under arbitrary network delays and partial partitions.

#### 1. Quorum Intersection Invariant
For any two quorums Q1 and Q2 chosen from a cluster of N nodes:
|Q1 intersect Q2| >= 1
When N = 2F + 1, each quorum requires at least F + 1 affirmative acknowledgments. Thus:
(F + 1) + (F + 1) - (2F + 1) = 1
This non-empty intersection guarantees that at least one node in any new quorum has observed the highest committed log term.

#### 2. Leader Election Term Monotonicity
The election timer is randomized between 150ms and 300ms. This prevents split votes and guarantees rapid convergence to a stable leader.

\`\`\`typescript
interface LogEntry {
  term: number;
  index: number;
  command: StateMachineCommand;
}
\`\`\`

#### Peer Review Citations
- Ongaro, D., & Ousterhout, J. (2014) *In Search of an Understandable Consensus Algorithm (Raft)*. USENIX ATC.
- Lamport, L. (1998) *The Part-Time Parliament*. ACM TOCS.`,
    type: 'ARTICLE',
    status: 'PUBLISHED',
    view_count: 1420,
    upvote_count: 89,
    comment_count: 14,
    is_pinned: true,
    published_at: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
    tags: ['systems', 'distributed-systems', 'research'],
    user_interactions: { has_upvoted: true, has_endorsed: true, has_bookmarked: true },
    author: {
      id: 'inst-dr-gupta',
      username: 'dr_arjun_gupta',
      display_name: 'Dr. Arjun Gupta',
      avatar_url: null,
      role: UserRole.EDUCATOR,
      verification_status: 'VERIFIED',
      headline: 'Professor of Distributed Systems & Cloud Infrastructure, IIT Bombay',
    },
  },
  {
    id: 'post-transformer-kv-cache',
    author_id: 'inst-priya-nair',
    title: 'Attention Mechanisms and Key-Value Caching in Transformer Inference Optimization',
    slug: 'attention-mechanisms-and-key-value-caching-in-transformer-inference',
    summary: 'Memory complexity decomposition and multi-query attention benchmarks for low-latency cognitive agents.',
    content: `### Computational Bottlenecks in Autoregressive Generation
During token generation, naive self-attention recomputes past keys and values at each decoding step, incurring O(S^2 * d) redundant operations.

#### KV-Cache Memory Formula
For sequence length S, layer count L, attention heads H, and dimension D:
Memory_KV = 2 * 2 * L * H * S * D * sizeof(FP16) bytes.

#### Multi-Query vs Multi-Head Attention
By sharing key and value projections across all attention heads, Multi-Query Attention (MQA) reduces KV-cache bandwidth demand by a factor of H, accelerating decode-phase throughput by up to 3.8x on edge accelerators.`,
    type: 'TUTORIAL',
    status: 'PUBLISHED',
    view_count: 980,
    upvote_count: 67,
    comment_count: 9,
    is_pinned: false,
    published_at: new Date(Date.now() - 1000 * 60 * 60 * 28).toISOString(),
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 36).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 28).toISOString(),
    tags: ['ai', 'machine-learning', 'inference'],
    user_interactions: { has_upvoted: false, has_endorsed: false, has_bookmarked: false },
    author: {
      id: 'inst-priya-nair',
      username: 'priya_nair',
      display_name: 'Priya Nair, M.Tech',
      avatar_url: null,
      role: UserRole.CREATOR,
      verification_status: 'VERIFIED',
      headline: 'Lead AI Systems Engineer & Open-Source LLM Maintainer',
    },
  },
  {
    id: 'post-sm2-spaced-repetition',
    author_id: 'demo-student-aarav-sharma',
    title: 'Algorithmic Proof: Logarithmic Bounds in Spaced Repetition (SuperMemo-2 Adaptation)',
    slug: 'algorithmic-proof-logarithmic-bounds-in-spaced-repetition',
    summary: 'Evaluating memory consolidation intervals under the Ebbinghaus forgetting curve using interval multipliers.',
    content: `### Mathematical Derivation of Review Intervals
The SuperMemo-2 algorithm models retention probability R(t) = exp(-t / S) where S represents memory stability.

#### Interval Recurrence
I(1) = 1, I(2) = 6, I(n) = I(n - 1) * EF
where Easiness Factor EF is updated as:
EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
with EF >= 1.30 and quality rating q in [0, 5].`,
    type: 'SNIPPET',
    status: 'PUBLISHED',
    view_count: 640,
    upvote_count: 42,
    comment_count: 6,
    is_pinned: false,
    published_at: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 50).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    tags: ['cs', 'algorithms', 'cognitive-science'],
    user_interactions: { has_upvoted: true, has_endorsed: false, has_bookmarked: false },
    author: {
      id: 'demo-student-aarav-sharma',
      username: 'aarav_sharma',
      display_name: 'Aarav Sharma',
      avatar_url: null,
      role: UserRole.STUDENT,
      verification_status: 'VERIFIED',
      headline: 'Secondary Scholar & Young Scientist | Physics & AI Researcher',
    },
  },
  {
    id: 'post-quantum-supremacy',
    author_id: 'user-alan-turing',
    title: 'Decoherence Thresholds and Fault-Tolerant Surface Codes in NISQ Computing',
    slug: 'decoherence-thresholds-and-fault-tolerant-surface-codes',
    summary: 'Evaluating error correction thresholds under noisy intermediate-scale quantum processor architectures.',
    content: `### Quantum State Stabilization
Surface codes represent the most promising pathway to physical fault-tolerant quantum computing, with an error threshold of approximately 1% per gate operation.

#### Stabilizer Formalism
Each syndrome measurement checks commutation relations detecting bit-flip (X) and phase-flip (Z) errors without collapsing quantum superpositions.`,
    type: 'ARTICLE',
    status: 'PUBLISHED',
    view_count: 1120,
    upvote_count: 78,
    comment_count: 11,
    is_pinned: false,
    published_at: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 80).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
    tags: ['math', 'physics', 'quantum'],
    user_interactions: { has_upvoted: false, has_endorsed: false, has_bookmarked: true },
    author: {
      id: 'user-alan-turing',
      username: 'alan_turing',
      display_name: 'Dr. Alan Turing',
      avatar_url: null,
      role: UserRole.EDUCATOR,
      verification_status: 'VERIFIED',
      headline: 'Fellow in Mathematical Logic & Theoretical Computation',
    },
  },
];

/**
 * Verified Academic Demo Communities (Guilds) for RSBVP Exhibition.
 */
export const DEMO_COMMUNITIES: (Community & {
  channels: CommunityChannel[];
  study_rooms: StudyRoom[];
  rules: string[];
  user_membership?: { role: 'MEMBER' | 'MODERATOR' | 'LEAD'; joined_at: string } | null;
})[] = [
  {
    id: 'comm-distributed-systems',
    creator_id: 'inst-dr-gupta',
    name: 'Distributed Systems & Cloud Guild',
    slug: 'distributed-systems',
    description: 'An advanced scholarly guild dedicated to rigorous research in Byzantine fault tolerance, consensus algorithms, peer-to-peer networks, and high-throughput transactional storage engines.',
    avatar_url: null,
    banner_url: null,
    is_private: false,
    member_count: 342,
    created_at: '2026-01-15T08:00:00Z',
    updated_at: '2026-11-20T14:30:00Z',
    rules: [
      'Maintain academic rigor: always cite original peer-reviewed papers when discussing algorithmic invariants.',
      'Constructive peer review: evaluate code, proofs, and architectural designs respectfully.',
      'Protect intellectual integrity: avoid unauthorized code dumps or plagiarism.',
    ],
    user_membership: {
      role: 'MEMBER',
      joined_at: '2026-02-01T10:00:00Z',
    },
    creator: {
      id: 'inst-dr-gupta',
      username: 'dr_arjun_gupta',
      display_name: 'Dr. Arjun Gupta',
      role: UserRole.EDUCATOR,
      verification_status: 'VERIFIED',
      skills: ['Distributed Systems', 'Raft', 'Paxos', 'Cloud Infrastructure'],
      is_banned: false,
      notification_preferences: {
        in_app: { comments: true, upvotes: true, endorsements: true, follows: true, system: true },
        email: { weekly_digest: true, major_announcements: true },
      },
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    channels: [
      {
        id: 'chan-ds-announcements',
        community_id: 'comm-distributed-systems',
        name: 'Announcements',
        slug: 'announcements',
        type: 'ANNOUNCEMENTS',
        description: 'Official guild schedules, paper reading calendars, and conference updates.',
        is_pinned: true,
        topic_count: 14,
        created_at: '2026-01-15T08:05:00Z',
        updated_at: '2026-11-20T10:00:00Z',
      },
      {
        id: 'chan-ds-consensus',
        community_id: 'comm-distributed-systems',
        name: 'Consensus Protocols',
        slug: 'consensus-protocols',
        type: 'DISCUSSIONS',
        description: 'Deep discussions on Raft, Paxos, Viewstamped Replication, and Tendermint BFT.',
        is_pinned: false,
        topic_count: 86,
        created_at: '2026-01-15T08:10:00Z',
        updated_at: '2026-11-25T11:00:00Z',
      },
      {
        id: 'chan-ds-paper-reading',
        community_id: 'comm-distributed-systems',
        name: 'Weekly Paper Reading',
        slug: 'weekly-paper-reading',
        type: 'DISCUSSIONS',
        description: 'Collaborative analysis of classic and recent SOSP, OSDI, and VLDB papers.',
        is_pinned: false,
        topic_count: 52,
        created_at: '2026-01-15T08:15:00Z',
        updated_at: '2026-11-24T16:00:00Z',
      },
    ],
    study_rooms: [
      {
        id: 'room-ds-1',
        community_id: 'comm-distributed-systems',
        title: 'Raft Log Replication Lab',
        description: 'Live collaborative debugging of cluster partition recovery and split-vote scenarios.',
        topic: 'Distributed Systems',
        active_participants: 6,
        max_participants: 12,
        is_voice_active: true,
        is_whiteboard_active: true,
        created_at: '2026-11-25T12:00:00Z',
      },
      {
        id: 'room-ds-2',
        community_id: 'comm-distributed-systems',
        title: 'Vector Clock Synchronization',
        description: 'Causality analysis and happens-before relations in decentralized state trees.',
        topic: 'Distributed Systems',
        active_participants: 3,
        max_participants: 8,
        is_voice_active: false,
        is_whiteboard_active: true,
        created_at: '2026-11-25T13:30:00Z',
      },
    ],
  },
  {
    id: 'comm-ai-cognitive',
    creator_id: 'inst-priya-nair',
    name: 'AI & Cognitive Architecture',
    slug: 'ai-cognitive-science',
    description: 'Scholarly collaboration investigating transformer attention dynamics, neural-symbolic hybrid reasoning, Socratic pedagogical agents, and model alignment.',
    avatar_url: null,
    banner_url: null,
    is_private: false,
    member_count: 518,
    created_at: '2026-01-20T09:00:00Z',
    updated_at: '2026-11-22T18:00:00Z',
    rules: [
      'Focus on first-principles understanding and reproducible scientific methodologies.',
      'Strict adherence to DPDP/COPPA age boundaries; no unvetted generative code execution.',
    ],
    user_membership: {
      role: 'MEMBER',
      joined_at: '2026-02-10T12:00:00Z',
    },
    creator: {
      id: 'inst-priya-nair',
      username: 'priya_nair',
      display_name: 'Priya Nair, M.Tech',
      role: UserRole.CREATOR,
      verification_status: 'VERIFIED',
      skills: ['Deep Learning', 'PyTorch', 'Transformer Architectures', 'LLM Alignment'],
      is_banned: false,
      notification_preferences: {
        in_app: { comments: true, upvotes: true, endorsements: true, follows: true, system: true },
        email: { weekly_digest: true, major_announcements: true },
      },
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    channels: [
      {
        id: 'chan-ai-general',
        community_id: 'comm-ai-cognitive',
        name: 'General Discussion',
        slug: 'general-discussion',
        type: 'DISCUSSIONS',
        description: 'Broad trends in cognitive AI, foundational models, and multi-modal reasoning.',
        is_pinned: true,
        topic_count: 112,
        created_at: '2026-01-20T09:05:00Z',
        updated_at: '2026-11-25T14:00:00Z',
      },
      {
        id: 'chan-ai-safety',
        community_id: 'comm-ai-cognitive',
        name: 'Safety & Socratic Alignment',
        slug: 'safety-and-alignment',
        type: 'QA_MENTORSHIP',
        description: 'Preventing hallucination, enforcing age-gated guidance, and Socratic pedagogical bounds.',
        is_pinned: false,
        topic_count: 48,
        created_at: '2026-01-20T09:10:00Z',
        updated_at: '2026-11-24T18:00:00Z',
      },
    ],
    study_rooms: [
      {
        id: 'room-ai-1',
        community_id: 'comm-ai-cognitive',
        title: 'Attention Head Visualization Room',
        description: 'Analyzing KV-cache memory dynamics and positional encoding representations.',
        topic: 'AI Systems',
        active_participants: 8,
        max_participants: 16,
        is_voice_active: true,
        is_whiteboard_active: true,
        created_at: '2026-11-25T14:00:00Z',
      },
    ],
  },
  {
    id: 'comm-discrete-math',
    creator_id: 'user-alan-turing',
    name: 'Discrete Mathematics & Logic Circle',
    slug: 'mathematical-foundations',
    description: 'Formal logic, graph theory, combinatorics, proof complexity, and type-theoretic foundations of computation.',
    avatar_url: null,
    banner_url: null,
    is_private: false,
    member_count: 275,
    created_at: '2026-02-01T10:00:00Z',
    updated_at: '2026-11-18T16:00:00Z',
    rules: [
      'Proof rigor is paramount: substantiate mathematical assertions with formal derivations.',
      'Encourage peer inquiry and scaffolded hints rather than spoiler solutions.',
    ],
    user_membership: null,
    creator: {
      id: 'user-alan-turing',
      username: 'alan_turing',
      display_name: 'Dr. Alan Turing',
      role: UserRole.EDUCATOR,
      verification_status: 'VERIFIED',
      skills: ['Mathematical Logic', 'Computability Theory', 'Cryptography'],
      is_banned: false,
      notification_preferences: {
        in_app: { comments: true, upvotes: true, endorsements: true, follows: true, system: true },
        email: { weekly_digest: true, major_announcements: true },
      },
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    channels: [
      {
        id: 'chan-math-proofs',
        community_id: 'comm-discrete-math',
        name: 'Formal Proofs',
        slug: 'formal-proofs',
        type: 'DISCUSSIONS',
        description: 'Constructive proofs, induction arguments, and formal verification in Lean/Coq.',
        is_pinned: true,
        topic_count: 64,
        created_at: '2026-02-01T10:05:00Z',
        updated_at: '2026-11-23T11:00:00Z',
      },
    ],
    study_rooms: [],
  },
];

export const DEMO_COMMUNITY_MEMBERS: Record<string, CommunityMember[]> = {
  'comm-distributed-systems': [
    {
      id: 'mem-1',
      community_id: 'comm-distributed-systems',
      user_id: 'inst-dr-gupta',
      role: 'LEAD',
      joined_at: '2026-01-15T08:00:00Z',
      profile: {
        id: 'inst-dr-gupta',
        username: 'dr_arjun_gupta',
        display_name: 'Dr. Arjun Gupta',
        role: UserRole.EDUCATOR,
        verification_status: 'VERIFIED',
        skills: ['Distributed Systems', 'Raft', 'Paxos'],
      is_banned: false,
      notification_preferences: {
        in_app: { comments: true, upvotes: true, endorsements: true, follows: true, system: true },
        email: { weekly_digest: true, major_announcements: true },
      },
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      },
    },
    {
      id: 'mem-2',
      community_id: 'comm-distributed-systems',
      user_id: 'demo-student-aarav-sharma',
      role: 'MEMBER',
      joined_at: '2026-02-01T10:00:00Z',
      profile: {
        id: 'demo-student-aarav-sharma',
        username: 'aarav_sharma',
        display_name: 'Aarav Sharma',
        role: UserRole.STUDENT,
        verification_status: 'VERIFIED',
        skills: ['Physics', 'Distributed Algorithms'],
      is_banned: false,
      notification_preferences: {
        in_app: { comments: true, upvotes: true, endorsements: true, follows: true, system: true },
        email: { weekly_digest: true, major_announcements: true },
      },
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      },
    },
    {
      id: 'mem-3',
      community_id: 'comm-distributed-systems',
      user_id: 'user-elena-vance',
      role: 'MODERATOR',
      joined_at: '2026-01-18T14:00:00Z',
      profile: {
        id: 'user-elena-vance',
        username: 'elena_vance',
        display_name: 'Prof. Elena Vance',
        role: UserRole.EDUCATOR,
        verification_status: 'VERIFIED',
        skills: ['Optics', 'Concurrency', 'Formal Methods'],
      is_banned: false,
      notification_preferences: {
        in_app: { comments: true, upvotes: true, endorsements: true, follows: true, system: true },
        email: { weekly_digest: true, major_announcements: true },
      },
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      },
    },
  ],
};
