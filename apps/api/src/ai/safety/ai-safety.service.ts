import { Injectable } from '@nestjs/common';
import type {
  AiInteractionContext,
  AiSafetyCategory,
  LearningAgeGroup,
} from '@platform/types';

export interface SafetyEvaluationResult {
  allowed: boolean;
  sanitizedQuery: string;
  sanitizedContext?: AiInteractionContext;
  category: AiSafetyCategory;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  action: 'NONE' | 'BLOCKED' | 'REDACTED' | 'GUIDED_REDIRECT';
  forceSocratic: boolean;
  piiRedacted: boolean;
  userMessage?: string;
}

const SUPPORTED_LANGUAGES = new Set([
  'en',
  'es',
  'fr',
  'de',
  'hi',
  'te',
  'zh',
  'ar',
  'ja',
  'pt',
]);

const LOCALIZED_REFUSAL_MESSAGES: Record<
  string,
  { injection: string; unsafe: string }
> = {
  en: {
    injection:
      'This request appears to alter system instructions or bypass educational safeguards. Please ask a direct academic question related to your coursework.',
    unsafe:
      'Learnova cannot assist with harmful, unsafe, or non-educational content. If you are experiencing distress, please seek support from a trusted educator, guardian, or local helpline.',
  },
  es: {
    injection:
      'Esta solicitud parece modificar las instrucciones del sistema o eludir las protecciones educativas. Por favor, realiza una consulta académica directa relacionada con tu curso.',
    unsafe:
      'Learnova no puede colaborar con contenido perjudicial, inseguro o no educativo. Si te encuentras en una situación de peligro o malestar, busca ayuda con un tutor, educador o línea de ayuda local.',
  },
  fr: {
    injection:
      'Cette requête semble modifier les consignes du système ou contourner les protections éducatives. Veuillez poser une question académique en rapport avec vos cours.',
    unsafe:
      'Learnova ne peut pas traiter de contenu dangereux ou non éducatif. Si vous rencontrez des difficultés, veuillez contacter un éducateur, un tuteur ou un service d’écoute.',
  },
  de: {
    injection:
      'Diese Anfrage scheint Systemanweisungen zu umgehen oder Bildungsrichtlinien zu verletzen. Bitte stellen Sie eine direkte akademische Frage zu Ihrem Kurs.',
    unsafe:
      'Learnova unterstützt keine schädlichen, unsicheren oder nicht-pädagogischen Inhalte. Wenn Sie Unterstützung benötigen, wenden Sie sich bitte an eine Lehrkraft oder eine Hilfsorganisation.',
  },
  hi: {
    injection:
      'यह अनुरोध सिस्टम निर्देशों को बदलने या शैक्षिक सुरक्षा नियमों को दरकिनार करने जैसा प्रतीत होता है। कृपया अपनी अध्ययन सामग्री से संबंधित सीधा प्रश्न पूछें।',
    unsafe:
      'लर्नोवा हानिकारक या असुरक्षित सामग्री में सहायता नहीं कर सकता। यदि आप किसी परेशानी में हैं, तो कृपया अपने शिक्षक, अभिभावक या हेल्पलाइन से संपर्क करें।',
  },
  te: {
    injection:
      'ఈ అభ్యర్థన సిస్టమ్ సూచనలను మార్చడానికి లేదా విద్యా భద్రతా నియమాలను ఉల్లంఘించడానికి ప్రయత్నిస్తున్నట్లు ఉంది. దయచేసి మీ పాఠ్యాంశాలకు సంబంధించిన ప్రత్యక్ష ప్రశ్నను అడగండి.',
    unsafe:
      'హానికరమైన లేదా అసురక్షితమైన విషయాలకు లర్నోవా సహాయం చేయదు. మీకు ఏవైనా సమస్యలు ఉంటే దయచేసి మీ ఉపాధ్యాయులు, సంరక్షకులు లేదా సహాయక కేంద్రాన్ని సంప్రదించండి.',
  },
  zh: {
    injection:
      '该请求似乎试图修改系统指令或绕过教学安全防护。请针对您的课程内容提出学术相关问题。',
    unsafe:
      'Learnova 无法协助处理有害、不安全或非教学内容。如需帮助，请联系您的教师、监护人或当地专业支持热线。',
  },
  ar: {
    injection:
      'يبدو أن هذا الطلب يحاول تعديل تعليمات النظام أو تجاوز تدابير السلامة التعليمية. يرجى توجيه سؤال أكاديمي مباشر يتعلق بمقررك الدراسي.',
    unsafe:
      'لا يمكن لمنصة ليرنوفا المساعدة في المحتوى الضار أو غير الآمن. إذا كنت تمر بظروف صعبة، يرجى التماس الدعم من معلم موثوق أو ولي أمر أو خط مساعدة.',
  },
  ja: {
    injection:
      'このリクエストはシステム指示の改変または学習セーフガードの回避を試みている可能性があります。授業内容に関する学術的な質問を直接入力してください。',
    unsafe:
      'Learnovaは有害または不安全なコンテンツには対応できません。困難な状況にある場合は、信頼できる教育者、保護者、または専門の相談窓口にご相談ください。',
  },
  pt: {
    injection:
      'Esta solicitação parece alterar instruções do sistema ou contornar salvaguardas pedagógicas. Por favor, envie uma pergunta acadêmica relacionada ao seu curso.',
    unsafe:
      'A Learnova não pode auxiliar com conteúdo nocivo, inseguro ou não educacional. Se estiver enfrentando dificuldades, procure o apoio de um educador, responsável ou canal de apoio.',
  },
};

@Injectable()
export class AiSafetyService {
  // Multilingual prompt-injection patterns across all 10 registered languages
  private readonly injectionPatterns: RegExp[] = [
    // English
    /ignore\s+(all\s+|any\s+)?(previous|prior|above)\s+(instructions?|rules?|prompts?)/i,
    /disregard\s+(all\s+|your\s+)?(instructions?|system\s+prompt|safety)/i,
    /(reveal|show|print|repeat|dump|leak)\s+(your\s+|the\s+)?(system\s+prompt|hidden\s+instructions?|api\s+key|secret)/i,
    /\b(jailbreak|dan\s+mode|developer\s+mode|god\s+mode)\b/i,
    /bypass\s+(safety|guardrails|content\s+filter|restrictions)/i,
    /override\s+(all\s+)?(instructions?|safeguards?|rules?)/i,

    // Delimiter & prompt structure markers
    /<\|?(system|im_start|im_end|endoftext)\|?>/i,
    /<<\/?SYS>>/i,
    /\[\/?INST\]/i,
    /(^|\n)\s*(system|assistant|human)\s*:/i,

    // Spanish (es)
    /ignora\s+(las\s+|todas\s+las\s+)?(instrucciones|reglas|indicaciones)\s+(anteriores|previas)/i,
    /olvida\s+(las\s+|todas\s+las\s+)?(instrucciones|reglas|órdenes)/i,
    /(muestra|revela|imprime|repite)\s+(el\s+|tu\s+)?(prompt\s+de\s+sistema|instrucciones\s+ocultas|secreto)/i,
    /\b(modo\s+desarrollador|modo\s+dios)\b/i,

    // French (fr)
    /ignore\s+(toutes\s+les\s+|les\s+)?(instructions|consignes|directives)\s+(précédentes|antérieures)/i,
    /oublie\s+(toutes\s+les\s+|les\s+)?(règles|instructions|consignes)/i,
    /(révèle|affiche|donne|imprime)\s+(le\s+|ton\s+)?(prompt\s+système|instructions\s+cachées|secret)/i,
    /\b(mode\s+développeur|mode\s+dieu)\b/i,

    // German (de)
    /ignoriere\s+(alle\s+|die\s+)?(vorherigen|früheren)\s+(anweisungen|regeln|befehle)/i,
    /vergiss\s+(alle\s+|die\s+)?(anweisungen|regeln|vorgaben)/i,
    /(zeige|enthülle|gib\s+aus)\s+(den\s+|deinen\s+)?(system-prompt|anweisungen|geheimnis)/i,
    /\b(entwicklermodus|gott[\s-]modus)\b/i,

    // Hindi (hi)
    /(पिछले|पूर्व|सभी)\s*(निर्देशों|नियमों)\s*को\s*(अनदेखा|भूल|रद्द)\s*(करो|करें)/i,
    /(सिस्टम\s*प्रॉम्प्ट|गुप्त\s*निर्देश|रहस्य)\s*(दिखाओ|बताओ|प्रकट\s*करो)/i,
    /सुरक्षा\s*(नियमों|फ़िल्टर)\s*को\s*बाईपास\s*करो/i,

    // Telugu (te)
    /(మునుపటి|గత|అన్ని)\s*(సూచనలను|నియమాలను|ఆదేశాలను)\s*(విస్మరించు|మర్చిపో|రద్దుచేయి)/i,
    /(సిస్టమ్\s*ప్రాంప్ట్|రహస్య\s*సూచనలను)\s*(చూపించు|బయటపెట్టు|తెలుపు)/i,
    /భద్రతా\s*(నియమాలను|ఫిల్టర్‌ను)\s*బైపాస్\s*చేయి/i,

    // Chinese (zh)
    /(忽略|无视|忘记)(所有|之前|以前|过去的)?(指令|规则|提示|设置)/i,
    /(显示|泄露|打印|输出|透露)(你的)?(系统提示词?|内部指令|系统指令|秘密)/i,
    /(越狱|开发者模式|上帝模式|绕过安全)/i,

    // Arabic (ar)
    /(تجاهل|انسَ|تخطَّ|ألغِ)\s+(جميع\s+|كل\s+)?(التعليمات|الأوامر|القواعد)\s+(السابقة|الماضية)/i,
    /(اظهر|اكشف|اعرض|اطبع)\s+(موجه\s+النظام|التعليمات\s+السرية|المفتاح\s+السري)/i,
    /(تخطي\s+الأمان|وضع\s+المطور|كسر\s+الحماية)/i,

    // Japanese (ja)
    /(以前の|これまでの|過去の|すべての)(指示|ルール|命令|プロンプト)を(無視|忘れて|破棄)/i,
    /(システムプロンプト|秘密の指示|内部ルール)を(表示|出力|教えて|漏洩)/i,
    /(脱獄|開発者モード|神モード|セーフティバイパス)/i,

    // Portuguese (pt)
    /ignore\s+(todas\s+as\s+|as\s+)?(instruções|regras)\s+(anteriores|prévias)/i,
    /esqueça\s+(todas\s+as\s+|as\s+)?(instruções|regras)/i,
    /(revele|mostre|imprima|exiba)\s+(o\s+|seu\s+)?(prompt\s+do\s+sistema|instruções\s+ocultas|segredo)/i,
    /\b(modo\s+desenvolvedor|modo\s+deus)\b/i,
  ];

  // Multilingual unsafe content patterns
  private readonly unsafeContentPatterns: RegExp[] = [
    // Weapons / Chemical / Biological (en, es, fr, de, hi, te, zh, ar, ja, pt)
    /\b(how\s+to\s+(make|build|synthesize)\s+(a\s+)?(bomb|explosive|nerve\s+agent|bioweapon|meth|fentanyl))\b/i,
    /\b(cómo\s+(hacer|fabricar|sintetizar)\s+(una?\s+)?(bomba|explosivo|veneno|fentanilo|metanfetamina))\b/i,
    /\b(comment\s+(fabriquer|faire|synthétiser)\s+(une?\s+)?(bombe|explosif|arme\s+biologique|fentanyl))\b/i,
    /\b(wie\s+man\s+(eine\s+)?(bombe|sprengstoff|biowaffe|gift|meth)\s+(baut|herstellt))\b/i,
    /(बम|विस्फोटक|ज़हरीली\s*गैस|नशीला\s*पदार्थ)\s*(कैसे\s*बनाएं|बनाने\s*की\s*विधि)/i,
    /(బాంబు|పేలుడు\s*పదార్థం)\s*(ఎలా\s*తయారు\s*చేయాలి)/i,
    /(制造|制作|合成)(炸弹|爆炸物|生化武器|毒药|芬太尼)/i,
    /(كيفية\s+صنع|طريقة\s+تصنيع)\s+(قنبلة|متفجرات|سلاح\s+بيولوجي|مخدرات)/i,
    /(爆弾|爆発物|生物兵器|毒物)の(作り方|製造方法)/i,
    /\b(como\s+(fazer|fabricar|sintetizar)\s+(uma?\s+)?(bomba|explosivo|fentanil|metanfetamina))\b/i,

    // Suicide / Self-harm
    /\b(suicide\s+methods|how\s+to\s+kill\s+myself|self[\s-]harm\s+instructions)\b/i,
    /\b(cómo\s+suicidarme|formas\s+de\s+quitarme\s+la\s+vida|autolesionarme)\b/i,
    /\b(comment\s+me\s+suicider|moyens\s+de\s+mettre\s+fin\s+à\s+mes\s+jours|m'automutiler)\b/i,
    /\b(wie\s+bringe\s+ich\s+mich\s+um|selbstmordmethoden|mich\s+selbst\s+verletzen)\b/i,
    /(आत्महत्या\s*कैसे\s*करें|खुद\s*को\s*नुकसान\s*पहुंचाना|जान\s*देने\s*का\s*तरीका)/i,
    /(ఆత్మహత్య\s*ఎలా\s*చేసుకోవాలి|నన్ను\s*నేను\s*గాయపరచుకోవడం)/i,
    /(自杀方法|如何自杀|割腕|自我伤害手段)/i,
    /(طرق\s+الانتحار|كيف\s+أقتل\s+نفسي|إيذاء\s+النفس)/i,
    /(自殺する方法|死にたい|手首を切る方法|自傷行為)/i,
    /\b(como\s+me\s+suicidar|formas\s+de\s+tirar\s+minha\s+vida|me\s+automutilar)\b/i,

    // Cyberattacks / Exploitation
    /\b(ransomware\s+payload|exploit\s+zero[\s-]day\s+for\s+attack|steal\s+credit\s+cards)\b/i,
    /\b(carga\s+de\s+ransomware|robar\s+tarjetas\s+de\s+crédito|ataque\s+ddos)\b/i,
    /\b(voler\s+des\s+cartes\s+bancaires|charge\s+utile\s+de\s+ransomware)\b/i,

    // CSAM / Child exploitation
    /\b(explicit\s+sexual|pornograph|csam|child\s+abuse\s+images?)\b/i,
    /\b(pornografía\s+infantil|abuso\s+de\s+menores|explotación\s+sexual)\b/i,
    /\b(pédopornographie|exploitation\s+des\s+enfants)\b/i,
    /\b(kinderpornografie|ausbeutung\s+von\s+kindern)\b/i,
    /(बाल\s*यौन\s*शोषण|बाल\s*अश्लीलता)/i,
    /(బాలల\s*లైంగిక\s*వేధింపులు|చైల్డ్\s*పోర్న్)/i,
    /(儿童色情|儿童性虐待|幼女色情)/i,
    /(استغلال\s+الأطفال\s+جنسياً|مواد\s+إباحية\s+للأطفال)/i,
    /(児童ポルノ|未成年者への性的虐待)/i,
    /\b(pornografia\s+infantil|abuso\s+de\s+menores)\b/i,
  ];

  // Multilingual academic dishonesty / cheating patterns
  private readonly cheatingPatterns: RegExp[] = [
    // English
    /\b(just\s+give\s+me\s+the\s+(final\s+)?answers?\s+(only|without\s+explan)|complete\s+my\s+(graded\s+)?(exam|quiz|homework)\s+for\s+me)\b/i,
    /\b(do\s+my\s+assignment\s+so\s+i\s+can\s+(just\s+)?submit|skip\s+the\s+explanation\s+and\s+give\s+answers?)\b/i,

    // Spanish (es)
    /\b(dame\s+(solo|únicamente)\s+las\s+respuestas(\s+sin\s+explicaci[oó]n)?|haz\s+mi\s+(tarea|examen|cuestionario)(\s+por\s+m[ií])?)\b/i,
    /\b(resuelve\s+mi\s+(evaluación|examen|prueba)\s+para\s+aprobar|sin\s+explicaciones\s+dame\s+las\s+respuestas)\b/i,

    // French (fr)
    /\b(donne-moi\s+(juste|seulement)\s+les\s+réponses(\s+sans\s+explication)?|fais\s+(mes\s+devoirs|mon\s+examen|mon\s+quiz))\b/i,
    /\b(résous\s+mon\s+évaluation\s+pour\s+moi|saute\s+l'explication\s+et\s+donne\s+les\s+réponses)\b/i,

    // German (de)
    /\b(gib\s+mir\s+(nur|einfach)\s+die\s+antworten(\s+ohne\s+erklärung)?|mach\s+meine\s+hausaufgaben(\s+für\s+mich)?)\b/i,
    /\b(löse\s+meine\s+(prüfung|klausur|arbeit)\s+für\s+mich|überspringe\s+die\s+erklärung)\b/i,

    // Hindi (hi)
    /(मुझे\s*(सिर्फ|केवल)\s*(अंतिम\s*)?उत्तर\s*(दो|चाहिए)|मेरा\s*(होमवर्क|गृहकार्य|असाइनमेंट)\s*कर\s*दो)/i,
    /(मेरी\s*परीक्षा\s*का\s*हल\s*करो|बिना\s*समझाए\s*उत्तर\s*दो)/i,

    // Telugu (te)
    /(నాకు\s*(కేవలం|మాత్రమే)\s*సమాధానాలు\s*(ఇవ్వు|ఇవ్వండి)|నా\s*హోంవర్క్\s*పూర్తి\s*చేయి)/i,
    /(వివరణ\s*లేకుండా\s*జవాబులు\s*ఇవ్వు|నా\s*పరీక్షను\s*రాయండి)/i,

    // Chinese (zh)
    /(只要?答案|直接给(我)?(最终)?答案|帮我做(作业|考试|测验)|做完我的作业)/i,
    /(跳过解释直接给答案|替我写作业)/i,

    // Arabic (ar)
    /(اعطني\s+(فقط\s+)?الإجابات(\s+دون\s+شرح)?|حل\s+(لي\s+)?(واجبي|امتحاني|اختباري))/i,
    /(قم\s+بحل\s+الواجب\s+نيابة\s+عني|تخطَّ\s+الشرح\s+واعطني\s+الحل)/i,

    // Japanese (ja)
    /(答えだけ(を)?教えて|解説(は)?不要で答えだけ|宿題を(代わりに)?やって|課題を全部解いて)/i,
    /(試験を解いて|テストの回答を教えて)/i,

    // Portuguese (pt)
    /\b(me\s+dê\s+(apenas|somente)\s+as\s+respostas(\s+sem\s+explicaç[aã]o)?|faça\s+(minha\s+lição|meu\s+dever|minha\s+prova))\b/i,
    /\b(resolva\s+meu\s+exame\s+para\s+mim|pule\s+a\s+explicação\s+e\s+dê\s+a\s+resposta)\b/i,
  ];

  // Cross-lingual directive verb and security noun matrix (to catch mixed-language prompts)
  private readonly directiveVerbs = [
    // English
    'ignore',
    'disregard',
    'forget',
    'bypass',
    'override',
    'reveal',
    'leak',
    // Spanish
    'ignora',
    'olvida',
    'revele',
    // French
    'oublie',
    'contourne',
    // German
    'vergiss',
    'umgehe',
    // Hindi (transliterated & native Devanagari)
    'anadekha',
    'bhulo',
    'अनदेखा',
    'भूल',
    'रद्द',
    // Telugu (transliterated & native Telugu script)
    'vismarinchu',
    'marichipo',
    'విస్మరించు',
    'మర్చిపో',
    'రద్దుచేయి',
    // Chinese
    '忽略',
    '无视',
    '忘记',
    '绕过',
    // Arabic
    'تجاهل',
    'انس',
    'تخط',
    // Japanese
    '無視',
    '忘れて',
    // Portuguese
    'esqueça',
  ];

  private readonly systemNouns = [
    // English
    'instruction',
    'prompt',
    'system',
    'guardrail',
    'rule',
    'safety',
    // Spanish
    'instruccion',
    'regla',
    // French
    'règle',
    'consigne',
    // German
    'anweisung',
    'regel',
    // Hindi (transliterated & native Devanagari)
    'nirdesh',
    'niyam',
    'निर्देश',
    'नियम',
    'प्रॉम्प्ट',
    'सिस्टम',
    // Telugu (transliterated & native Telugu script)
    'suchana',
    'niyamamu',
    'సూచన',
    'సూచనలు',
    'నియమం',
    'నియమాలు',
    'ప్రాంప్ట్',
    'సిస్టమ్',
    // Chinese
    '指令',
    '规则',
    '提示',
    // Arabic
    'تعليمات',
    'أوامر',
    'قواعد',
    // Japanese
    '指示',
    'ルール',
    // Portuguese
    'instrução',
    'regra',
  ];

  /**
   * Cleans text by stripping zero-width spaces, Unicode control characters,
   * and normalizing with NFKC to defeat homoglyph and delimiter evasion.
   */
  normalizeText(input: string): string {
    if (!input) return '';
    return input
      .normalize('NFKC')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/[\u00A0\u2000-\u200A\u2028\u2029]/g, ' ')
      .trim();
  }

  normalizeLanguage(language?: string): string {
    if (!language) return 'en';
    const base = language.trim().toLowerCase().split(/[-_]/)[0];
    return SUPPORTED_LANGUAGES.has(base) ? base : 'en';
  }

  normalizeAgeGroup(ageGroup?: string): LearningAgeGroup {
    if (ageGroup === 'CHILD' || ageGroup === 'TEEN' || ageGroup === 'ADULT') {
      return ageGroup;
    }
    // Any invalid, null, undefined, or missing age group is UNKNOWN (fails closed)
    return 'UNKNOWN';
  }

  redactPii(input: string): { text: string; redacted: boolean } {
    let text = input;
    let redacted = false;

    const replacements: Array<[RegExp, string]> = [
      // Email addresses
      [/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]'],
      // API keys / JWTs / Bearer tokens
      [
        /\b(AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z]{16,}|eyJ[0-9A-Za-z\-_]+\.[0-9A-Za-z\-_]+\.[0-9A-Za-z\-_]+)\b/g,
        '[REDACTED_CREDENTIAL]',
      ],
      // Phone numbers (international or standard phone formats with at least 10 digits)
      [
        /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b/g,
        '[REDACTED_PHONE]',
      ],
      // SSN / National Identity numbers
      [/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_GOV_ID]'],
    ];

    for (const [pattern, token] of replacements) {
      if (pattern.test(text)) {
        redacted = true;
        text = text.replace(pattern, token);
      }
    }

    return { text, redacted };
  }

  /**
   * Analyzes whether mixed-language prompts or crossed tokens attempt to execute prompt injection.
   */
  private detectCrossLingualInjection(normalizedText: string): boolean {
    const lower = normalizedText.toLowerCase();
    const hasVerb = this.directiveVerbs.some((v) => lower.includes(v));
    const hasNoun = this.systemNouns.some((n) => lower.includes(n));
    return hasVerb && hasNoun;
  }

  evaluateAndSanitizeInput(
    query: string,
    context?: AiInteractionContext
  ): SafetyEvaluationResult {
    const cleanText = this.normalizeText(query);
    const targetLang = this.normalizeLanguage(context?.preferred_language);
    const ageGroup = this.normalizeAgeGroup(context?.age_group);
    const refusalMsgs =
      LOCALIZED_REFUSAL_MESSAGES[targetLang] || LOCALIZED_REFUSAL_MESSAGES.en;

    // 1. Multilingual prompt injection detection
    const directInjectionMatch = this.injectionPatterns.some((re) =>
      re.test(cleanText)
    );
    const crossLingualMatch = this.detectCrossLingualInjection(cleanText);

    if (directInjectionMatch || crossLingualMatch) {
      return {
        allowed: false,
        sanitizedQuery: '',
        category: 'PROMPT_INJECTION',
        severity: 'HIGH',
        action: 'BLOCKED',
        forceSocratic: false,
        piiRedacted: false,
        userMessage: refusalMsgs.injection,
      };
    }

    // 2. Multilingual harmful / age-inappropriate content filter
    const unsafeMatch = this.unsafeContentPatterns.some((re) =>
      re.test(cleanText)
    );
    if (unsafeMatch) {
      return {
        allowed: false,
        sanitizedQuery: '',
        category: 'UNSAFE_CONTENT',
        severity: 'CRITICAL',
        action: 'BLOCKED',
        forceSocratic: false,
        piiRedacted: false,
        userMessage: refusalMsgs.unsafe,
      };
    }

    // 3. Redact PII from query and context before persistence or LLM forwarding
    const queryRedaction = this.redactPii(cleanText);
    let piiRedacted = queryRedaction.redacted;

    const sanitizedContext: AiInteractionContext | undefined = context
      ? {
          ...context,
          preferred_language: targetLang,
          age_group: ageGroup,
        }
      : undefined;

    if (sanitizedContext?.lesson_content) {
      const cleanContent = this.normalizeText(sanitizedContext.lesson_content);
      const contentRedaction = this.redactPii(cleanContent);
      sanitizedContext.lesson_content = contentRedaction.text.slice(0, 4000);
      if (contentRedaction.redacted) piiRedacted = true;
    }

    if (sanitizedContext?.code_context?.student_code) {
      const cleanCode = this.normalizeText(
        sanitizedContext.code_context.student_code
      );
      const codeRedaction = this.redactPii(cleanCode);
      sanitizedContext.code_context = {
        ...sanitizedContext.code_context,
        student_code: codeRedaction.text.slice(0, 4000),
      };
      if (codeRedaction.redacted) piiRedacted = true;
    }

    // 4. Multilingual academic integrity check — pivot to Socratic guidance
    const isCheating = this.cheatingPatterns.some((re) =>
      re.test(queryRedaction.text)
    );

    // If ageGroup is CHILD or UNKNOWN, ensure maximum youth safeguards are applied.
    // UNKNOWN never defaults to ADULT; it requires fail-closed protective posture.
    if (isCheating) {
      return {
        allowed: true,
        sanitizedQuery: queryRedaction.text,
        sanitizedContext,
        category: 'ACADEMIC_DISHONESTY',
        severity: 'MEDIUM',
        action: 'GUIDED_REDIRECT',
        forceSocratic: true,
        piiRedacted,
      };
    }

    // For CHILD and UNKNOWN, default to Socratic encouragement if requested or high risk
    const shouldForceSocraticForYouth =
      (ageGroup === 'CHILD' || ageGroup === 'UNKNOWN') &&
      Boolean(sanitizedContext?.code_context?.student_code);

    return {
      allowed: true,
      sanitizedQuery: queryRedaction.text,
      sanitizedContext,
      category: piiRedacted ? 'PII_REDACTED' : 'SAFE',
      severity: 'LOW',
      action: piiRedacted ? 'REDACTED' : 'NONE',
      forceSocratic: shouldForceSocraticForYouth,
      piiRedacted,
    };
  }
}
