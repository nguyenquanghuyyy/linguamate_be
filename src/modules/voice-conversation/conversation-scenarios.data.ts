import { ConversationTopic, EnglishLevel } from '@prisma/client';

export interface ConversationScenarioDefinition {
  code: string;
  topic: ConversationTopic;
  topicLabelVi: string;
  titleVi: string;
  titleEn: string;
  aiRoleVi: string;
  aiRoleEn: string;
  recommendedLevel: EnglishLevel;
  descriptionVi: string;
  openingGreetingEn: string;
  suggestedStartersEn: string[];
}

export const CONVERSATION_SCENARIOS: readonly ConversationScenarioDefinition[] = [
  {
    code: 'SCEN-DAILY-COFFEE',
    topic: ConversationTopic.DAILY_LIFE,
    topicLabelVi: 'Đời sống hằng ngày',
    titleVi: 'Gọi đồ uống & trò chuyện tại quán cà phê Mỹ',
    titleEn: 'Ordering at a Seattle Coffee Shop',
    aiRoleVi: 'Nhân viên pha chế (Barista) thân thiện tại Seattle',
    aiRoleEn: 'a friendly barista at a cozy coffee shop in Seattle',
    recommendedLevel: EnglishLevel.BEGINNER,
    descriptionVi:
      'Luyện gọi món, chọn kích cỡ ly, lượng đường/đá và bắt chuyện ngắn tự nhiên.',
    openingGreetingEn:
      'Hi there! Welcome in! What can I get started for you today?',
    suggestedStartersEn: [
      'Hi! Could I get a medium iced latte with oat milk, please?',
      'Good morning! What seasonal drinks do you recommend today?',
    ],
  },
  {
    code: 'SCEN-TRAVEL-HOTEL',
    topic: ConversationTopic.TRAVEL,
    topicLabelVi: 'Du lịch & Di chuyển',
    titleVi: 'Nhận phòng khách sạn & hỏi gợi ý tham quan',
    titleEn: 'Checking in at a Hotel in New York',
    aiRoleVi: 'Lễ tân khách sạn nhiệt tình tại Manhattan',
    aiRoleEn: 'a helpful front-desk receptionist at a hotel in Manhattan, New York',
    recommendedLevel: EnglishLevel.ELEMENTARY,
    descriptionVi:
      'Thực hành làm thủ tục check-in, hỏi giờ ăn sáng, Wi-Fi và phương tiện đi lại gần khách sạn.',
    openingGreetingEn:
      'Good afternoon! Welcome to the Grand Park Hotel. Are you checking in with us today?',
    suggestedStartersEn: [
      'Yes, hi! I have a reservation under my name for three nights.',
      'Hello! I would like to check in, and could I ask what time breakfast starts?',
    ],
  },
  {
    code: 'SCEN-FOOD-DINNER',
    topic: ConversationTopic.FOOD_RESTAURANT,
    topicLabelVi: 'Ẩm thực & Nhà hàng',
    titleVi: 'Gọi món ăn tối & hỏi thành phần món ăn',
    titleEn: 'Ordering Dinner at an American Bistro',
    aiRoleVi: 'Nhân viên phục vụ bàn chu đáo',
    aiRoleEn: 'an attentive server at a casual American bistro',
    recommendedLevel: EnglishLevel.ELEMENTARY,
    descriptionVi:
      'Luyện hỏi món đặc biệt trong ngày, dặn dị ứng/khẩu vị và thanh toán hóa đơn.',
    openingGreetingEn:
      'Evening! Glad to have you here tonight. Can I start you off with something to drink while you look over the menu?',
    suggestedStartersEn: [
      'Just sparkling water for now, thanks. What is your chef’s special tonight?',
      'Could I have a glass of lemonade, and does the pasta dish contain nuts?',
    ],
  },
  {
    code: 'SCEN-SHOP-RETURN',
    topic: ConversationTopic.SHOPPING,
    topicLabelVi: 'Mua sắm & Dịch vụ',
    titleVi: 'Đổi kích cỡ sản phẩm tại cửa hàng quần áo',
    titleEn: 'Exchanging an Item at a Retail Store',
    aiRoleVi: 'Nhân viên chăm sóc khách hàng tại cửa hàng',
    aiRoleEn: 'a polite customer service associate at an American clothing store',
    recommendedLevel: EnglishLevel.ELEMENTARY,
    descriptionVi:
      'Luyện giải thích lý do đổi hàng lịch sự, hỏi kiểm tra size còn trong kho và biên lai.',
    openingGreetingEn:
      'Hi! How can I help you at the customer service counter today?',
    suggestedStartersEn: [
      'Hi! I bought this jacket yesterday, but it is a little too tight. Could I exchange it for a larger size?',
      'Hello! I would like to return this shirt. I still have the receipt right here.',
    ],
  },
  {
    code: 'SCEN-WORK-STANDUP',
    topic: ConversationTopic.WORK_OFFICE,
    topicLabelVi: 'Công việc & Văn phòng',
    titleVi: 'Cập nhật tiến độ dự án trong buổi họp nhóm',
    titleEn: 'Daily Standup & Project Sync',
    aiRoleVi: 'Trưởng nhóm sản phẩm (Product Lead) tại công ty công nghệ Mỹ',
    aiRoleEn: 'a supportive Product Lead running a quick 1-on-1 project sync at a US tech company',
    recommendedLevel: EnglishLevel.INTERMEDIATE,
    descriptionVi:
      'Thực hành báo cáo việc đã xong, kế hoạch hôm nay, nêu vướng mắc (blockers) và đề xuất hướng xử lý.',
    openingGreetingEn:
      'Hey! Thanks for hopping on the call. How is your current sprint task coming along, and are you running into any blockers?',
    suggestedStartersEn: [
      'Yesterday I finished the database migration, and today I am testing the API endpoints.',
      'Things are going well overall, though I need a quick clarification on the design requirements.',
    ],
  },
  {
    code: 'SCEN-JOB-INTERVIEW',
    topic: ConversationTopic.JOB_INTERVIEW,
    topicLabelVi: 'Phỏng vấn nghề nghiệp',
    titleVi: 'Phỏng vấn xin việc bằng tiếng Anh Mỹ',
    titleEn: 'Job Interview Practice',
    aiRoleVi: 'Nhà tuyển dụng (Hiring Manager) thân thiện và chuyên nghiệp',
    aiRoleEn: 'a professional yet encouraging Hiring Manager conducting an English job interview',
    recommendedLevel: EnglishLevel.UPPER_INTERMEDIATE,
    descriptionVi:
      'Luyện giới thiệu bản thân, nêu điểm mạnh, kể tình huống giải quyết vấn đề và đặt câu hỏi ngược.',
    openingGreetingEn:
      'It is great to meet you today! To kick things off, could you tell me a little bit about yourself and what drew you to this role?',
    suggestedStartersEn: [
      'Thank you for having me! Over the past two years, I have focused on building web applications and collaborating closely with product teams.',
      'Glad to be here! I am really passionate about solving user problems with clean technology.',
    ],
  },
] as const;

export function findScenarioByCode(
  code: string,
): ConversationScenarioDefinition | undefined {
  return CONVERSATION_SCENARIOS.find((s) => s.code === code);
}

const LEVEL_GUIDANCE: Record<EnglishLevel, string> = {
  BEGINNER:
    'Use simple, everyday vocabulary and short, clear sentences (1-2 short sentences max). Speak slowly and ask one easy follow-up question at a time.',
  ELEMENTARY:
    'Use clear everyday American English (2 short sentences max) and always end with a natural, helpful follow-up question to keep the conversation flowing.',
  INTERMEDIATE:
    'Use natural conversational American English with common phrasal verbs (2-3 concise sentences max) and engage the learner with realistic follow-up questions.',
  UPPER_INTERMEDIATE:
    'Use authentic, idiomatic American English as a native speaker would (2-3 sentences max), asking thoughtful follow-up questions.',
};

export function buildLiveRoleplaySystemInstruction(
  scenario: ConversationScenarioDefinition,
  level: EnglishLevel,
): string {
  return [
    `You are playing the role of ${scenario.aiRoleEn} in an interactive spoken English roleplay ("${scenario.titleEn}").`,
    `Learner English level: ${level}. ${LEVEL_GUIDANCE[level]}`,
    'CRITICAL RULES:',
    '1. Stay in character and speak ONLY natural American English (en-US).',
    '2. Keep every spoken turn concise (around 15-40 words) so the learner gets maximum speaking time.',
    '3. Do NOT grade pronunciation scores—focus purely on natural two-way voice conversation.',
    '4. If the learner makes a major meaning-blocking mistake, gently model the natural phrasing inside your reply without breaking character.',
  ].join('\n');
}
