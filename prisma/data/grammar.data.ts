import { EnglishLevel, GrammarExerciseType } from '@prisma/client';

export interface GrammarFormulaSeed {
  label: string;
  structure: string;
  exampleEn: string;
  exampleVi: string;
}

export interface GrammarUsageSeed {
  title: string;
  detailVi: string;
  exampleEn: string;
  exampleVi: string;
}

export interface GrammarMistakeSeed {
  wrongEn: string;
  rightEn: string;
  noteVi: string;
}

export interface GrammarExerciseSeed {
  code: string;
  questionType: GrammarExerciseType;
  promptVi: string;
  sentenceEn: string;
  options?: string[];
  correctAnswer: string;
  acceptedAnswers: string[];
  explanationVi: string;
  relatedRuleVi: string;
  extraExampleEn: string;
  extraExampleVi: string;
  sortOrder: number;
}

export interface GrammarLessonSeed {
  code: string;
  titleEn: string;
  titleVi: string;
  level: EnglishLevel;
  summaryVi: string;
  formulas: GrammarFormulaSeed[];
  usages: GrammarUsageSeed[];
  commonMistakes: GrammarMistakeSeed[];
  sortOrder: number;
  exercises: GrammarExerciseSeed[];
}

export interface GrammarGroupSeed {
  code: string;
  nameEn: string;
  nameVi: string;
  descriptionVi: string;
  sortOrder: number;
  lessons: GrammarLessonSeed[];
}

export const GRAMMAR_SEED: GrammarGroupSeed[] = [
  {
    code: 'GRP-TENSES',
    nameEn: 'Core English Tenses',
    nameVi: 'Các thì cốt lõi trong tiếng Anh',
    descriptionVi:
      'Làm chủ 4 thì quan trọng nhất dùng trong 85% hội thoại và công việc hằng ngày.',
    sortOrder: 1,
    lessons: [
      {
        code: 'GRAM-L01',
        titleEn: 'Present Simple',
        titleVi: 'Thì Hiện tại đơn',
        level: EnglishLevel.BEGINNER,
        summaryVi:
          'Diễn tả thói quen lặp lại, sự thật hiển nhiên, lịch trình cố định và trạng thái ổn định ở hiện tại.',
        formulas: [
          {
            label: 'Khẳng định (+)',
            structure: 'S + V(s/es) + O  |  S + am/is/are + N/Adj',
            exampleEn: 'She works at a tech company in Seattle.',
            exampleVi: 'Cô ấy làm việc tại một công ty công nghệ ở Seattle.',
          },
          {
            label: 'Phủ định (-)',
            structure: "S + do/does + not + V-inf  |  S + am/is/are + not + ...",
            exampleEn: "He doesn't drink coffee after 5 PM.",
            exampleVi: 'Anh ấy không uống cà phê sau 5 giờ chiều.',
          },
          {
            label: 'Nghi vấn (?)',
            structure: 'Do/Does + S + V-inf?  |  Am/Is/Are + S + ...?',
            exampleEn: 'Do you practice English every morning?',
            exampleVi: 'Bạn có luyện tiếng Anh mỗi sáng không?',
          },
        ],
        usages: [
          {
            title: 'Thói quen và lịch sinh hoạt hằng ngày',
            detailVi:
              'Thường đi kèm trạng từ tần suất: always, usually, often, sometimes, rarely, never, every day.',
            exampleEn: 'I usually wake up at 6:30 AM.',
            exampleVi: 'Tôi thường thức dậy lúc 6 giờ 30 sáng.',
          },
          {
            title: 'Sự thật hiển nhiên & lịch trình cố định',
            detailVi:
              'Dùng cho chân lý khoa học hoặc giờ tàu, xe buýt, chuyến bay, lịch họp cố định.',
            exampleEn: 'The train to Boston leaves at 8:15 AM.',
            exampleVi: 'Chuyến tàu đi Boston khởi hành lúc 8 giờ 15 sáng.',
          },
        ],
        commonMistakes: [
          {
            wrongEn: 'She go to work by bus every day.',
            rightEn: 'She goes to work by bus every day.',
            noteVi:
              'Chủ ngữ ngôi thứ 3 số ít (he/she/it) bắt buộc chia động từ thêm -s/-es.',
          },
          {
            wrongEn: "He doesn't likes spicy food.",
            rightEn: "He doesn't like spicy food.",
            noteVi:
              'Sau trợ động từ does/doesn’t, động từ chính phải đưa về dạng nguyên mẫu (không thêm -s).',
          },
        ],
        sortOrder: 1,
        exercises: [
          {
            code: 'GRAM-EX-001',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn đáp án đúng để hoàn thành câu ở thì Hiện tại đơn:',
            sentenceEn: 'My manager ______ our project progress every Monday morning.',
            options: ['review', 'reviews', 'reviewing', 'is review'],
            correctAnswer: 'reviews',
            acceptedAnswers: ['reviews'],
            explanationVi:
              'Chủ ngữ "My manager" là ngôi thứ 3 số ít và câu có dấu hiệu lặp lại "every Monday morning", nên động từ phải thêm "-s" thành "reviews".',
            relatedRuleVi: 'Ngôi thứ 3 số ít (he/she/it/danh từ số ít) + V-s/es.',
            extraExampleEn: 'The team meets every Friday afternoon.',
            extraExampleVi: 'Nhóm họp vào mỗi chiều thứ Sáu.',
            sortOrder: 1,
          },
          {
            code: 'GRAM-EX-002',
            questionType: GrammarExerciseType.FILL_BLANK,
            promptVi: 'Chia động từ trong ngoặc ở dạng phủ định (viết gọn hoặc đầy đủ):',
            sentenceEn: 'David ______ (not / understand) the new software yet.',
            correctAnswer: "doesn't understand",
            acceptedAnswers: ["doesn't understand", 'does not understand'],
            explanationVi:
              'Với chủ ngữ số ít "David", ta dùng trợ động từ phủ định "doesn’t" (hoặc "does not") và giữ nguyên mẫu động từ "understand".',
            relatedRuleVi: "Phủ định Hiện tại đơn: He/She/It + doesn't + V-inf.",
            extraExampleEn: "She doesn't know his phone number.",
            extraExampleVi: 'Cô ấy không biết số điện thoại của anh ấy.',
            sortOrder: 2,
          },
          {
            code: 'GRAM-EX-003',
            questionType: GrammarExerciseType.ERROR_CORRECTION,
            promptVi: 'Câu sau có 1 từ sai ngữ pháp. Hãy nhập từ đúng thay thế cho từ bị sai:',
            sentenceEn: 'Does your sister lives near the airport? (Sửa từ "lives")',
            correctAnswer: 'live',
            acceptedAnswers: ['live'],
            explanationVi:
              'Trong câu hỏi đã có trợ động từ "Does", động từ chính phải ở dạng nguyên mẫu không chia "-s", nên "lives" phải sửa thành "live".',
            relatedRuleVi: 'Câu hỏi Hiện tại đơn: Does + S + V-inf (không thêm s/es).',
            extraExampleEn: 'Does this bus stop at Central Station?',
            extraExampleVi: 'Xe buýt này có dừng ở ga Trung tâm không?',
            sortOrder: 3,
          },
          {
            code: 'GRAM-EX-004',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn đáp án đúng cho câu diễn tả lịch trình cố định:',
            sentenceEn: 'Our flight to San Francisco ______ at 9:40 tonight.',
            options: ['depart', 'departs', 'departed', 'departing'],
            correctAnswer: 'departs',
            acceptedAnswers: ['departs'],
            explanationVi:
              'Lịch trình chuyến bay cố định dùng thì Hiện tại đơn. Chủ ngữ "Our flight" là số ít nên chia "departs".',
            relatedRuleVi: 'Dùng Hiện tại đơn cho thời gian biểu, giờ tàu/xe/máy bay.',
            extraExampleEn: 'The museum opens at 9 AM on weekends.',
            extraExampleVi: 'Bảo tàng mở cửa lúc 9 giờ sáng vào cuối tuần.',
            sortOrder: 4,
          },
        ],
      },
      {
        code: 'GRAM-L02',
        titleEn: 'Present Continuous',
        titleVi: 'Thì Hiện tại tiếp diễn',
        level: EnglishLevel.BEGINNER,
        summaryVi:
          'Diễn tả hành động đang diễn ra ngay lúc nói, xu hướng tạm thời hoặc kế hoạch cá nhân đã sắp xếp gần.',
        formulas: [
          {
            label: 'Khẳng định (+)',
            structure: 'S + am / is / are + V-ing',
            exampleEn: 'I am preparing slides for the client meeting right now.',
            exampleVi: 'Tôi đang chuẩn bị slide cho buổi họp khách hàng ngay lúc này.',
          },
          {
            label: 'Phủ định (-)',
            structure: 'S + am / is / are + not + V-ing',
            exampleEn: 'They are not working from the office today.',
            exampleVi: 'Hôm nay họ không làm việc tại văn phòng.',
          },
          {
            label: 'Nghi vấn (?)',
            structure: 'Am / Is / Are + S + V-ing?',
            exampleEn: 'Are you listening to the pronunciation audio?',
            exampleVi: 'Bạn đang nghe audio phát âm phải không?',
          },
        ],
        usages: [
          {
            title: 'Hành động đang xảy ra ngay thời điểm nói',
            detailVi: 'Đi kèm: now, right now, at the moment, Look!, Listen!',
            exampleEn: 'Listen! Someone is knocking at the door.',
            exampleVi: 'Nghe kìa! Ai đó đang gõ cửa.',
          },
          {
            title: 'Kế hoạch cá nhân chắc chắn trong tương lai gần',
            detailVi: 'Khi đã hẹn lịch cụ thể (thường có thời gian như tonight, tomorrow, next week).',
            exampleEn: 'We are having dinner with our team tonight.',
            exampleVi: 'Tối nay chúng tôi sẽ ăn tối cùng cả nhóm.',
          },
        ],
        commonMistakes: [
          {
            wrongEn: 'I working on a new mobile app right now.',
            rightEn: 'I am working on a new mobile app right now.',
            noteVi: 'Không được quên động từ to-be (am/is/are) đứng trước V-ing.',
          },
          {
            wrongEn: 'I am knowing the answer.',
            rightEn: 'I know the answer.',
            noteVi:
              'Các động từ trạng thái (know, want, like, believe, understand) không dùng ở thì tiếp diễn.',
          },
        ],
        sortOrder: 2,
        exercises: [
          {
            code: 'GRAM-EX-005',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn dạng đúng cho hành động đang diễn ra ngay lúc nói:',
            sentenceEn: 'Please be quiet. The students ______ their speaking test right now.',
            options: ['take', 'are taking', 'takes', 'took'],
            correctAnswer: 'are taking',
            acceptedAnswers: ['are taking'],
            explanationVi:
              'Có dấu hiệu "Please be quiet" và "right now" chỉ hành động đang diễn ra, chủ ngữ số nhiều "The students" đi với "are taking".',
            relatedRuleVi: 'Chủ ngữ số nhiều + are + V-ing.',
            extraExampleEn: 'The engineers are testing the new feature at the moment.',
            extraExampleVi: 'Các kỹ sư đang kiểm thử tính năng mới ngay lúc này.',
            sortOrder: 1,
          },
          {
            code: 'GRAM-EX-006',
            questionType: GrammarExerciseType.FILL_BLANK,
            promptVi: 'Điền dạng đúng của động từ trong ngoặc (gồm cả to-be):',
            sentenceEn: 'Look outside! It ______ (rain) heavily.',
            correctAnswer: 'is raining',
            acceptedAnswers: ['is raining', "'s raining"],
            explanationVi:
              'Từ cảm thán "Look outside!" cho thấy mưa đang rơi ngay lúc nói → dùng "is raining" cho chủ ngữ "It".',
            relatedRuleVi: 'It + is + V-ing.',
            extraExampleEn: 'The wind is blowing really hard today.',
            extraExampleVi: 'Hôm nay gió đang thổi rất mạnh.',
            sortOrder: 2,
          },
          {
            code: 'GRAM-EX-007',
            questionType: GrammarExerciseType.ERROR_CORRECTION,
            promptVi: 'Động từ trạng thái dưới đây đang chia sai thì. Hãy nhập dạng đúng thay cho "am wanting":',
            sentenceEn: 'I am wanting to improve my American accent this year. (Sửa cụm "am wanting")',
            correctAnswer: 'want',
            acceptedAnswers: ['want'],
            explanationVi:
              '"Want" là động từ chỉ trạng thái mong muốn (stative verb), không chia tiếp diễn. Sửa "am wanting" thành "want".',
            relatedRuleVi: 'Động từ trạng thái (want, know, need, love, prefer) dùng thì đơn.',
            extraExampleEn: 'She needs more practice with final consonants.',
            extraExampleVi: 'Cô ấy cần luyện thêm về phụ âm cuối.',
            sortOrder: 3,
          },
          {
            code: 'GRAM-EX-008',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn câu đúng diễn tả lịch hẹn đã chốt tối nay:',
            sentenceEn: 'We ______ our designer at 7 PM tonight to review the prototype.',
            options: ['meet', 'are meeting', 'met', 'meets'],
            correctAnswer: 'are meeting',
            acceptedAnswers: ['are meeting'],
            explanationVi:
              'Cuộc hẹn đã chốt giờ và địa điểm trong tương lai gần ("at 7 PM tonight") dùng Hiện tại tiếp diễn "are meeting".',
            relatedRuleVi: 'Hiện tại tiếp diễn diễn tả kế hoạch cá nhân đã sắp xếp.',
            extraExampleEn: 'I am flying to Chicago tomorrow morning.',
            extraExampleVi: 'Sáng mai tôi sẽ bay tới Chicago.',
            sortOrder: 4,
          },
        ],
      },
      {
        code: 'GRAM-L03',
        titleEn: 'Past Simple',
        titleVi: 'Thì Quá khứ đơn',
        level: EnglishLevel.ELEMENTARY,
        summaryVi:
          'Diễn tả hành động đã bắt đầu và kết thúc hoàn toàn tại một thời điểm xác định trong quá khứ.',
        formulas: [
          {
            label: 'Khẳng định (+)',
            structure: 'S + V-ed / V2  |  S + was / were + ...',
            exampleEn: 'We launched the first beta version last month.',
            exampleVi: 'Chúng tôi đã ra mắt bản thử nghiệm đầu tiên vào tháng trước.',
          },
          {
            label: 'Phủ định (-)',
            structure: "S + didn't + V-inf  |  S + wasn't / weren't + ...",
            exampleEn: "I didn't receive your confirmation email yesterday.",
            exampleVi: 'Hôm qua tôi không nhận được email xác nhận của bạn.',
          },
          {
            label: 'Nghi vấn (?)',
            structure: 'Did + S + V-inf?  |  Was / Were + S + ...?',
            exampleEn: 'Did you finish the grammar exercises last night?',
            exampleVi: 'Tối qua bạn đã làm xong bài tập ngữ pháp chưa?',
          },
        ],
        usages: [
          {
            title: 'Sự kiện có mốc thời gian quá khứ rõ ràng',
            detailVi: 'Đi kèm: yesterday, last week/month/year, two days ago, in 2022.',
            exampleEn: 'She graduated from university in 2023.',
            exampleVi: 'Cô ấy tốt nghiệp đại học vào năm 2023.',
          },
          {
            title: 'Chuỗi hành động nối tiếp nhau trong quá khứ',
            detailVi: 'Kể lại các sự việc xảy ra lần lượt từ đầu đến cuối.',
            exampleEn: 'He opened the laptop, joined the call, and shared his screen.',
            exampleVi: 'Anh ấy mở máy tính, vào cuộc gọi và chia sẻ màn hình.',
          },
        ],
        commonMistakes: [
          {
            wrongEn: 'Did you went to the workshop yesterday?',
            rightEn: 'Did you go to the workshop yesterday?',
            noteVi: 'Sau trợ động từ "Did / didn’t", động từ chính trở về nguyên mẫu (go, không dùng went).',
          },
        ],
        sortOrder: 3,
        exercises: [
          {
            code: 'GRAM-EX-009',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn đáp án đúng với mốc thời gian "two days ago":',
            sentenceEn: 'Our team ______ a helpful discussion with the client two days ago.',
            options: ['have', 'has', 'had', 'having'],
            correctAnswer: 'had',
            acceptedAnswers: ['had'],
            explanationVi:
              '"Two days ago" là mốc quá khứ đã kết thúc, dạng quá khứ bất quy tắc (V2) của "have" là "had".',
            relatedRuleVi: 'Mốc "... ago" luôn đi với thì Quá khứ đơn (V2/V-ed).',
            extraExampleEn: 'I bought this microphone three weeks ago.',
            extraExampleVi: 'Tôi đã mua chiếc micro này ba tuần trước.',
            sortOrder: 1,
          },
          {
            code: 'GRAM-EX-010',
            questionType: GrammarExerciseType.FILL_BLANK,
            promptVi: 'Điền dạng phủ định quá khứ của động từ trong ngoặc:',
            sentenceEn: 'They ______ (not / attend) the conference last week.',
            correctAnswer: "didn't attend",
            acceptedAnswers: ["didn't attend", 'did not attend'],
            explanationVi:
              'Phủ định ở Quá khứ đơn dùng "didn’t" (hoặc "did not") + động từ nguyên mẫu "attend".',
            relatedRuleVi: "S + didn't + V-inf cho mọi ngôi chủ ngữ.",
            extraExampleEn: "She didn't forget to send the summary.",
            extraExampleVi: 'Cô ấy đã không quên gửi bản tóm tắt.',
            sortOrder: 2,
          },
          {
            code: 'GRAM-EX-011',
            questionType: GrammarExerciseType.ERROR_CORRECTION,
            promptVi: 'Sửa động từ sai trong câu hỏi Quá khứ đơn sau:',
            sentenceEn: 'Did you saw the error message on the screen? (Sửa từ "saw")',
            correctAnswer: 'see',
            acceptedAnswers: ['see'],
            explanationVi:
              'Đã mượn trợ động từ "Did" ở đầu câu hỏi nên động từ chính phải trả về nguyên mẫu "see" thay vì "saw".',
            relatedRuleVi: 'Did + S + V-inf?',
            extraExampleEn: 'Did they arrive on time?',
            extraExampleVi: 'Họ có đến đúng giờ không?',
            sortOrder: 3,
          },
          {
            code: 'GRAM-EX-012',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn động từ to-be đúng ở thì Quá khứ đơn:',
            sentenceEn: 'The instructions ______ very clear, so everyone finished quickly.',
            options: ['was', 'were', 'is', 'been'],
            correctAnswer: 'were',
            acceptedAnswers: ['were'],
            explanationVi:
              'Chủ ngữ "The instructions" là danh từ số nhiều và vế sau dùng "finished" (quá khứ), nên chọn "were".',
            relatedRuleVi: 'Chủ ngữ số nhiều + were (quá khứ của are).',
            extraExampleEn: 'We were excited about the test results.',
            extraExampleVi: 'Chúng tôi đã rất hào hứng về kết quả kiểm tra.',
            sortOrder: 4,
          },
        ],
      },
      {
        code: 'GRAM-L04',
        titleEn: 'Present Perfect',
        titleVi: 'Thì Hiện tại hoàn thành',
        level: EnglishLevel.INTERMEDIATE,
        summaryVi:
          'Kết nối quá khứ với hiện tại: diễn tả trải nghiệm, hành động bắt đầu trong quá khứ kéo dài tới nay, hoặc sự việc vừa xảy ra để lại kết quả ở hiện tại.',
        formulas: [
          {
            label: 'Khẳng định (+)',
            structure: 'S + have / has + V3 / V-ed',
            exampleEn: 'I have practiced pronunciation for three months.',
            exampleVi: 'Tôi đã luyện phát âm được ba tháng rồi.',
          },
          {
            label: 'Phủ định (-)',
            structure: "S + haven't / hasn't + V3 / V-ed",
            exampleEn: "She hasn't finished her report yet.",
            exampleVi: 'Cô ấy vẫn chưa hoàn thành báo cáo.',
          },
          {
            label: 'Nghi vấn (?)',
            structure: 'Have / Has + S + (ever) + V3 / V-ed?',
            exampleEn: 'Have you ever traveled to New York?',
            exampleVi: 'Bạn đã bao giờ đi du lịch tới New York chưa?',
          },
        ],
        usages: [
          {
            title: 'Hành động kéo dài từ quá khứ đến hiện tại (for / since)',
            detailVi: 'Dùng "for + khoảng thời gian" (for 2 years) và "since + mốc thời gian" (since 2022).',
            exampleEn: 'He has worked here since 2021.',
            exampleVi: 'Anh ấy đã làm việc ở đây từ năm 2021.',
          },
          {
            title: 'Trải nghiệm hoặc hành động vừa hoàn tất (just / already / yet / ever)',
            detailVi: 'Không nêu mốc thời gian quá khứ cụ thể như yesterday hay last year.',
            exampleEn: 'We have already fixed the login issue.',
            exampleVi: 'Chúng tôi đã sửa xong lỗi đăng nhập rồi.',
          },
        ],
        commonMistakes: [
          {
            wrongEn: 'I have met him yesterday.',
            rightEn: 'I met him yesterday.',
            noteVi: 'Khi có mốc quá khứ cụ thể ("yesterday"), bắt buộc dùng Quá khứ đơn, không dùng Hiện tại hoàn thành.',
          },
          {
            wrongEn: 'She has lived in Hanoi since five years.',
            rightEn: 'She has lived in Hanoi for five years.',
            noteVi: '"five years" là khoảng thời gian → phải dùng "for", không dùng "since".',
          },
        ],
        sortOrder: 4,
        exercises: [
          {
            code: 'GRAM-EX-013',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn đáp án đúng với dấu hiệu "since January":',
            sentenceEn: 'Minh ______ more than 200 English words since January.',
            options: ['learned', 'has learned', 'have learned', 'is learning'],
            correctAnswer: 'has learned',
            acceptedAnswers: ['has learned'],
            explanationVi:
              'Cụm "since January" diễn tả hành động kéo dài từ tháng 1 đến hiện tại; chủ ngữ ngôi 3 số ít "Minh" đi với "has learned".',
            relatedRuleVi: 'S (số ít) + has + V3/V-ed + since + mốc thời gian.',
            extraExampleEn: 'She has studied Japanese since high school.',
            extraExampleVi: 'Cô ấy đã học tiếng Nhật từ hồi cấp ba.',
            sortOrder: 1,
          },
          {
            code: 'GRAM-EX-014',
            questionType: GrammarExerciseType.FILL_BLANK,
            promptVi: 'Điền "for" hoặc "since" vào chỗ trống:',
            sentenceEn: 'We have known each other ______ more than six years.',
            correctAnswer: 'for',
            acceptedAnswers: ['for'],
            explanationVi:
              '"More than six years" là một khoảng thời gian (duration), nên phải dùng giới từ "for".',
            relatedRuleVi: 'for + khoảng thời gian | since + mốc thời gian.',
            extraExampleEn: 'They have been friends for a decade.',
            extraExampleVi: 'Họ đã là bạn suốt một thập kỷ.',
            sortOrder: 2,
          },
          {
            code: 'GRAM-EX-015',
            questionType: GrammarExerciseType.ERROR_CORRECTION,
            promptVi: 'Tìm và nhập dạng đúng thay cho cụm bị sai thì trong câu sau:',
            sentenceEn: 'I have visited Da Nang last summer. (Sửa cụm "have visited")',
            correctAnswer: 'visited',
            acceptedAnswers: ['visited'],
            explanationVi:
              'Câu có mốc thời gian quá khứ đã kết thúc rõ ràng "last summer", nên phải chia Quá khứ đơn "visited" thay vì "have visited".',
            relatedRuleVi: 'Không dùng Hiện tại hoàn thành với mốc quá khứ xác định (yesterday, last ...).',
            extraExampleEn: 'She went to London last December.',
            extraExampleVi: 'Cô ấy đã đến London vào tháng 12 năm ngoái.',
            sortOrder: 3,
          },
          {
            code: 'GRAM-EX-016',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn trạng từ phù hợp nhất đứng cuối câu phủ định Hiện tại hoàn thành:',
            sentenceEn: "I haven't submitted the final report ______.",
            options: ['already', 'just', 'yet', 'ever'],
            correctAnswer: 'yet',
            acceptedAnswers: ['yet'],
            explanationVi:
              '"Yet" đứng cuối câu phủ định hoặc câu hỏi ở thì Hiện tại hoàn thành với nghĩa "vẫn chưa / đã ... chưa".',
            relatedRuleVi: "Haven't / Hasn't + V3 ... yet.",
            extraExampleEn: 'Have you checked your email yet?',
            extraExampleVi: 'Bạn đã kiểm tra email chưa?',
            sortOrder: 4,
          },
        ],
      },
    ],
  },
  {
    code: 'GRP-PARTS',
    nameEn: 'Articles, Prepositions & Comparisons',
    nameVi: 'Từ loại, Mạo từ & Giới từ',
    descriptionVi:
      'Khắc phục những lỗi phổ biến nhất của người Việt khi dùng a/an/the, in/on/at và câu so sánh.',
    sortOrder: 2,
    lessons: [
      {
        code: 'GRAM-L05',
        titleEn: 'Articles: a, an, the',
        titleVi: 'Mạo từ a / an / the',
        level: EnglishLevel.BEGINNER,
        summaryVi:
          'Phân biệt danh từ xác định và không xác định, cách chọn a hay an theo âm phát âm (không chỉ theo chữ cái).',
        formulas: [
          {
            label: 'Mạo từ bất định a / an',
            structure: 'a + âm phụ âm | an + âm nguyên âm (/æ, e, ɪ, ɒ, ʌ, .../)',
            exampleEn: 'It takes an hour to reach a university near downtown.',
            exampleVi: 'Mất một tiếng để đến một trường đại học gần trung tâm.',
          },
          {
            label: 'Mạo từ xác định the',
            structure: 'the + danh từ đã được nhắc tới / duy nhất / người nghe đều biết',
            exampleEn: 'Please close the window near your desk.',
            exampleVi: 'Làm ơn đóng cửa sổ gần bàn làm việc của bạn.',
          },
        ],
        usages: [
          {
            title: 'Chọn a hay an dựa trên ÂM ĐẦU TIÊN khi đọc',
            detailVi:
              '"hour" bắt đầu bằng âm /aʊ/ (chữ h câm) nên dùng "an hour"; "university" bắt đầu bằng âm /j/ nên dùng "a university".',
            exampleEn: 'She is an honest leader and a useful mentor.',
            exampleVi: 'Cô ấy là một lãnh đạo trung thực và một người cố vấn hữu ích.',
          },
          {
            title: 'Dùng "the" cho vật duy nhất hoặc so sánh nhất',
            detailVi: 'Ví dụ: the sun, the internet, the best way, the first step.',
            exampleEn: 'Practice is the best way to speak naturally.',
            exampleVi: 'Luyện tập là cách tốt nhất để nói tự nhiên.',
          },
        ],
        commonMistakes: [
          {
            wrongEn: 'He is an university student.',
            rightEn: 'He is a university student.',
            noteVi: '"university" đọc là /ˌjuːnɪˈvɜːrsəti/ bắt đầu bằng phụ âm /j/ nên phải dùng "a".',
          },
        ],
        sortOrder: 1,
        exercises: [
          {
            code: 'GRAM-EX-017',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn mạo từ đúng dựa theo cách phát âm của danh từ:',
            sentenceEn: 'The meeting lasted almost ______ hour.',
            options: ['a', 'an', 'the', 'không dùng mạo từ'],
            correctAnswer: 'an',
            acceptedAnswers: ['an'],
            explanationVi:
              'Chữ "h" trong "hour" (/ˈaʊər/) là âm câm, từ bắt đầu bằng âm nguyên âm nên dùng "an hour".',
            relatedRuleVi: 'an + danh từ đếm được số ít bắt đầu bằng âm nguyên âm.',
            extraExampleEn: 'He waited for an honest answer.',
            extraExampleVi: 'Anh ấy đã chờ một câu trả lời trung thực.',
            sortOrder: 1,
          },
          {
            code: 'GRAM-EX-018',
            questionType: GrammarExerciseType.FILL_BLANK,
            promptVi: 'Điền mạo từ thích hợp (a / an / the):',
            sentenceEn: 'I bought a new laptop yesterday. ______ laptop is super light.',
            correctAnswer: 'The',
            acceptedAnswers: ['The', 'the'],
            explanationVi:
              'Chiếc laptop đã được nhắc tới ở câu trước nên sang câu thứ hai đã trở thành đối tượng xác định → dùng "The".',
            relatedRuleVi: 'Lần đầu nhắc tới dùng a/an; nhắc lại lần hai dùng the.',
            extraExampleEn: 'We found a cafe. The cafe had great coffee.',
            extraExampleVi: 'Chúng tôi tìm thấy một quán cà phê. Quán đó có cà phê rất ngon.',
            sortOrder: 2,
          },
          {
            code: 'GRAM-EX-019',
            questionType: GrammarExerciseType.ERROR_CORRECTION,
            promptVi: 'Sửa mạo từ bị dùng sai trong câu sau:',
            sentenceEn: 'She attended an university in California. (Sửa từ "an")',
            correctAnswer: 'a',
            acceptedAnswers: ['a'],
            explanationVi:
              '"University" phát âm bắt đầu bằng âm /j/ (giống "you") là âm phụ âm nên phải dùng "a", không dùng "an".',
            relatedRuleVi: 'Phân biệt a/an theo phiên âm IPA, không chỉ nhìn chữ cái u/e/o/a/i.',
            extraExampleEn: 'This is a useful pronunciation tip.',
            extraExampleVi: 'Đây là một mẹo phát âm hữu ích.',
            sortOrder: 3,
          },
          {
            code: 'GRAM-EX-020',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn mạo từ đúng cho cấu trúc so sánh nhất:',
            sentenceEn: 'That was ______ most helpful workshop I have ever attended.',
            options: ['a', 'an', 'the', 'any'],
            correctAnswer: 'the',
            acceptedAnswers: ['the'],
            explanationVi:
              'Trước dạng so sánh nhất ("most helpful") bắt buộc dùng mạo từ xác định "the".',
            relatedRuleVi: 'the + tính từ so sánh nhất (the best, the most ...).',
            extraExampleEn: 'This is the clearest explanation.',
            extraExampleVi: 'Đây là lời giải thích rõ ràng nhất.',
            sortOrder: 4,
          },
        ],
      },
      {
        code: 'GRAM-L06',
        titleEn: 'Prepositions: in, on, at',
        titleVi: 'Giới từ thời gian & địa điểm: in / on / at',
        level: EnglishLevel.ELEMENTARY,
        summaryVi:
          'Quy tắc "kim tự tháp ngược" giúp nhớ ngay giới từ in (rộng) → on (vừa/bề mặt/ngày) → at (điểm cụ thể/giờ chính xác).',
        formulas: [
          {
            label: 'Thời gian (Time)',
            structure: 'in (tháng/năm/mùa) | on (ngày/thứ) | at (giờ chính xác/night)',
            exampleEn: 'The class starts at 7:30 PM on Tuesday in September.',
            exampleVi: 'Lớp học bắt đầu lúc 7:30 tối thứ Ba trong tháng Chín.',
          },
          {
            label: 'Địa điểm (Place)',
            structure: 'in (không gian kín/thành phố) | on (bề mặt/tầng/đường) | at (địa chỉ cụ thể)',
            exampleEn: 'Her office is on the 5th floor at 42 Main Street in Austin.',
            exampleVi: 'Văn phòng của cô ấy ở tầng 5 tại số 42 phố Main ở Austin.',
          },
        ],
        usages: [
          {
            title: 'Ghi nhớ nhanh in / on / at theo độ chi tiết',
            detailVi: 'Càng cụ thể (một điểm giờ hay địa chỉ có số nhà) thì dùng "at"; có thứ/ngày thì luôn dùng "on".',
            exampleEn: 'We have a team lunch on Friday at noon.',
            exampleVi: 'Chúng tôi có bữa trưa nhóm vào thứ Sáu lúc 12 giờ trưa.',
          },
        ],
        commonMistakes: [
          {
            wrongEn: 'The meeting is in Monday morning.',
            rightEn: 'The meeting is on Monday morning.',
            noteVi: 'Bình thường dùng "in the morning", nhưng hễ gắn thêm thứ ("Monday morning") thì phải dùng "on".',
          },
        ],
        sortOrder: 2,
        exercises: [
          {
            code: 'GRAM-EX-021',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn giới từ thời gian đúng cho thứ trong tuần:',
            sentenceEn: 'Our pronunciation club meets ______ Wednesday evenings.',
            options: ['in', 'on', 'at', 'by'],
            correctAnswer: 'on',
            acceptedAnswers: ['on'],
            explanationVi:
              'Khi có tên thứ trong tuần ("Wednesday evenings"), luôn dùng giới từ "on".',
            relatedRuleVi: 'on + thứ trong tuần / ngày cụ thể / buổi kèm thứ.',
            extraExampleEn: 'My birthday is on May 14th.',
            extraExampleVi: 'Sinh nhật tôi vào ngày 14 tháng 5.',
            sortOrder: 1,
          },
          {
            code: 'GRAM-EX-022',
            questionType: GrammarExerciseType.FILL_BLANK,
            promptVi: 'Điền giới từ thích hợp (in / on / at):',
            sentenceEn: 'Let’s meet ______ 8:30 AM outside the coffee shop.',
            correctAnswer: 'at',
            acceptedAnswers: ['at'],
            explanationVi:
              'Trước một mốc giờ chính xác ("8:30 AM"), ta luôn dùng giới từ "at".',
            relatedRuleVi: 'at + giờ chính xác (at 8:30 AM, at noon, at midnight).',
            extraExampleEn: 'The webinar starts at 9 o’clock.',
            extraExampleVi: 'Hội thảo trực tuyến bắt đầu lúc 9 giờ.',
            sortOrder: 2,
          },
          {
            code: 'GRAM-EX-023',
            questionType: GrammarExerciseType.ERROR_CORRECTION,
            promptVi: 'Sửa giới từ sai trong câu chỉ tầng nhà sau:',
            sentenceEn: 'The library is in the third floor. (Sửa từ "in")',
            correctAnswer: 'on',
            acceptedAnswers: ['on'],
            explanationVi:
              'Tầng của tòa nhà được xem như một bề mặt nên phải dùng "on the third floor", không dùng "in".',
            relatedRuleVi: 'on + bề mặt / tầng lầu (on the table, on the 3rd floor).',
            extraExampleEn: 'Our studio is on the second floor.',
            extraExampleVi: 'Phòng thu của chúng tôi ở tầng hai.',
            sortOrder: 3,
          },
          {
            code: 'GRAM-EX-024',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn giới từ đúng cho năm:',
            sentenceEn: 'She moved to Seattle ______ 2024 to join a startup.',
            options: ['at', 'on', 'in', 'to'],
            correctAnswer: 'in',
            acceptedAnswers: ['in'],
            explanationVi:
              'Trước năm, tháng, mùa hoặc thế kỷ, luôn dùng giới từ "in" ("in 2024").',
            relatedRuleVi: 'in + tháng / năm / mùa.',
            extraExampleEn: 'It gets quite chilly here in winter.',
            extraExampleVi: 'Mùa đông ở đây khá lạnh.',
            sortOrder: 4,
          },
        ],
      },
      {
        code: 'GRAM-L07',
        titleEn: 'Comparatives & Superlatives',
        titleVi: 'So sánh hơn & So sánh nhất',
        level: EnglishLevel.ELEMENTARY,
        summaryVi:
          'So sánh hai hoặc nhiều đối tượng với tính từ ngắn (-er / -est), tính từ dài (more / the most) và các dạng bất quy tắc.',
        formulas: [
          {
            label: 'So sánh hơn (2 đối tượng)',
            structure: 'Adj-er + than (ngắn)  |  more + Adj + than (dài)',
            exampleEn: 'Audio feedback is more accurate than guessing alone.',
            exampleVi: 'Phản hồi bằng âm thanh chính xác hơn việc tự đoán một mình.',
          },
          {
            label: 'So sánh nhất (≥ 3 đối tượng)',
            structure: 'the + Adj-est (ngắn)  |  the most + Adj (dài)',
            exampleEn: 'Consistency is the most important habit in language learning.',
            exampleVi: 'Sự đều đặn là thói quen quan trọng nhất khi học ngoại ngữ.',
          },
        ],
        usages: [
          {
            title: 'Các tính từ bất quy tắc bắt buộc thuộc lòng',
            detailVi: 'good → better → the best | bad → worse → the worst | far → farther/further → the farthest/furthest.',
            exampleEn: 'Your fluency is much better than last month.',
            exampleVi: 'Độ trôi chảy của bạn tốt hơn tháng trước rất nhiều.',
          },
        ],
        commonMistakes: [
          {
            wrongEn: 'This exercise is more easier than the previous one.',
            rightEn: 'This exercise is easier than the previous one.',
            noteVi: 'Không dùng đồng thời cả "more" lẫn đuôi "-er" (lỗi lặp so sánh).',
          },
        ],
        sortOrder: 3,
        exercises: [
          {
            code: 'GRAM-EX-025',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn dạng so sánh hơn đúng của tính từ bất quy tắc "good":',
            sentenceEn: 'Practicing 15 minutes every day is ______ than cramming once a month.',
            options: ['gooder', 'more good', 'better', 'best'],
            correctAnswer: 'better',
            acceptedAnswers: ['better'],
            explanationVi:
              'Có từ "than" (so sánh hơn giữa 2 cách học); dạng so sánh hơn bất quy tắc của "good" là "better".',
            relatedRuleVi: 'good → better (so sánh hơn) → the best (so sánh nhất).',
            extraExampleEn: 'This headset sounds much better than my old one.',
            extraExampleVi: 'Chiếc tai nghe này nghe hay hơn nhiều so với cái cũ của tôi.',
            sortOrder: 1,
          },
          {
            code: 'GRAM-EX-026',
            questionType: GrammarExerciseType.FILL_BLANK,
            promptVi: 'Điền dạng so sánh hơn của tính từ dài trong ngoặc:',
            sentenceEn: 'Spaced repetition is ______ (effective) than passive reading.',
            correctAnswer: 'more effective',
            acceptedAnswers: ['more effective'],
            explanationVi:
              '"Effective" là tính từ 3 âm tiết (tính từ dài), nên so sánh hơn phải dùng "more effective".',
            relatedRuleVi: 'Tính từ dài (≥ 2 âm tiết không tận cùng bằng -y) + more ... than.',
            extraExampleEn: 'Working remotely is more flexible than commuting daily.',
            extraExampleVi: 'Làm việc từ xa linh hoạt hơn đi lại mỗi ngày.',
            sortOrder: 2,
          },
          {
            code: 'GRAM-EX-027',
            questionType: GrammarExerciseType.ERROR_CORRECTION,
            promptVi: 'Sửa lỗi lặp so sánh trong câu sau (nhập dạng đúng thay cho "more faster"):',
            sentenceEn: 'The new server responds more faster than before. (Sửa cụm "more faster")',
            correctAnswer: 'faster',
            acceptedAnswers: ['faster'],
            explanationVi:
              '"Fast" là tính từ/trạng từ ngắn 1 âm tiết nên chỉ thêm "-er" thành "faster", không thêm "more" phía trước.',
            relatedRuleVi: 'Không kết hợp "more" với đuôi "-er".',
            extraExampleEn: 'She speaks much faster when she is excited.',
            extraExampleVi: 'Cô ấy nói nhanh hơn nhiều khi hào hứng.',
            sortOrder: 3,
          },
          {
            code: 'GRAM-EX-028',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn dạng so sánh nhất đúng:',
            sentenceEn: 'Among all the lessons, this topic was ______ to understand.',
            options: ['easier', 'easiest', 'the easiest', 'the most easy'],
            correctAnswer: 'the easiest',
            acceptedAnswers: ['the easiest'],
            explanationVi:
              '"Easy" kết thúc bằng "-y" nên đổi "y → iest" và bắt buộc có "the" phía trước → "the easiest".',
            relatedRuleVi: 'Tính từ 2 âm tiết kết thúc bằng -y → the + ...iest.',
            extraExampleEn: 'Today is the busiest day of the week.',
            extraExampleVi: 'Hôm nay là ngày bận rộn nhất trong tuần.',
            sortOrder: 4,
          },
        ],
      },
    ],
  },
  {
    code: 'GRP-CONDITIONALS',
    nameEn: 'Conditional Sentences',
    nameVi: 'Câu điều kiện (Loại 1, 2, 3)',
    descriptionVi:
      'Diễn đạt điều kiện có thật ở tương lai, giả định trái hiện tại và tiếc nuối trong quá khứ.',
    sortOrder: 3,
    lessons: [
      {
        code: 'GRAM-L08',
        titleEn: 'First Conditional',
        titleVi: 'Câu điều kiện loại 1',
        level: EnglishLevel.ELEMENTARY,
        summaryVi:
          'Diễn tả tình huống có thật và rất có thể xảy ra ở hiện tại hoặc tương lai nếu điều kiện được đáp ứng.',
        formulas: [
          {
            label: 'Cấu trúc chuẩn',
            structure: 'If + S + V (Hiện tại đơn), S + will / can / may + V-inf',
            exampleEn: 'If you review these words today, you will remember them longer.',
            exampleVi: 'Nếu bạn ôn những từ này hôm nay, bạn sẽ nhớ chúng lâu hơn.',
          },
        ],
        usages: [
          {
            title: 'Dự đoán, lời hứa hoặc cảnh báo thực tế',
            detailVi: 'Tuyệt đối không dùng "will" bên trong mệnh đề "If".',
            exampleEn: 'If it rains tomorrow, we will hold the workshop online.',
            exampleVi: 'Nếu ngày mai trời mưa, chúng tôi sẽ tổ chức hội thảo trực tuyến.',
          },
        ],
        commonMistakes: [
          {
            wrongEn: 'If you will practice daily, your pronunciation will improve.',
            rightEn: 'If you practice daily, your pronunciation will improve.',
            noteVi: 'Mệnh đề If loại 1 dùng Hiện tại đơn ("practice"), KHÔNG dùng "will practice".',
          },
        ],
        sortOrder: 1,
        exercises: [
          {
            code: 'GRAM-EX-029',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn đáp án đúng cho mệnh đề chính câu điều kiện loại 1:',
            sentenceEn: 'If you speak slowly and clearly, listeners ______ you easily.',
            options: ['understood', 'will understand', 'would understand', 'understanding'],
            correctAnswer: 'will understand',
            acceptedAnswers: ['will understand'],
            explanationVi:
              'Mệnh đề If chia Hiện tại đơn ("speak") → đây là điều kiện loại 1, mệnh đề chính dùng "will + V-inf".',
            relatedRuleVi: 'Loại 1: If + Hiện tại đơn, S + will + V-inf.',
            extraExampleEn: 'If we leave now, we will catch the 8 PM train.',
            extraExampleVi: 'Nếu chúng ta đi bây giờ, ta sẽ kịp chuyến tàu 8 giờ tối.',
            sortOrder: 1,
          },
          {
            code: 'GRAM-EX-030',
            questionType: GrammarExerciseType.FILL_BLANK,
            promptVi: 'Chia động từ trong ngoặc ở mệnh đề If loại 1:',
            sentenceEn: 'If she ______ (finish) the task early, she will join us for coffee.',
            correctAnswer: 'finishes',
            acceptedAnswers: ['finishes'],
            explanationVi:
              'Mệnh đề If loại 1 dùng Hiện tại đơn; chủ ngữ "she" nên "finish" thêm "-es" thành "finishes".',
            relatedRuleVi: 'Mệnh đề If loại 1 chia Hiện tại đơn đúng theo chủ ngữ.',
            extraExampleEn: 'If he studies hard, he will pass the interview.',
            extraExampleVi: 'Nếu anh ấy học chăm, anh ấy sẽ vượt qua buổi phỏng vấn.',
            sortOrder: 2,
          },
          {
            code: 'GRAM-EX-031',
            questionType: GrammarExerciseType.ERROR_CORRECTION,
            promptVi: 'Sửa cụm sai trong mệnh đề If sau:',
            sentenceEn: 'If it will snow tomorrow, the office will stay closed. (Sửa cụm "will snow")',
            correctAnswer: 'snows',
            acceptedAnswers: ['snows'],
            explanationVi:
              'Không dùng "will" trong mệnh đề If; phải chia Hiện tại đơn ngôi 3 số ít là "snows".',
            relatedRuleVi: 'Không dùng will trong mệnh đề If ở điều kiện loại 1.',
            extraExampleEn: 'If the flight arrives late, call me immediately.',
            extraExampleVi: 'Nếu chuyến bay đến muộn, hãy gọi ngay cho tôi.',
            sortOrder: 3,
          },
          {
            code: 'GRAM-EX-032',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn liên từ thay thế cho "If ... not":',
            sentenceEn: 'You will miss the deadline ______ you start writing today.',
            options: ['if', 'unless', 'because', 'when'],
            correctAnswer: 'unless',
            acceptedAnswers: ['unless'],
            explanationVi:
              '"Unless" có nghĩa là "trừ khi / nếu không" (= if you do not start writing today).',
            relatedRuleVi: 'Unless + mệnh đề khẳng định = If ... not.',
            extraExampleEn: 'We cannot ship the update unless all tests pass.',
            extraExampleVi: 'Chúng ta không thể phát hành bản cập nhật trừ khi mọi bài test đều đạt.',
            sortOrder: 4,
          },
        ],
      },
      {
        code: 'GRAM-L09',
        titleEn: 'Second Conditional',
        titleVi: 'Câu điều kiện loại 2',
        level: EnglishLevel.INTERMEDIATE,
        summaryVi:
          'Diễn tả tình huống giả định không có thật hoặc khó xảy ra ở hiện tại/tương lai, và dùng để đưa lời khuyên.',
        formulas: [
          {
            label: 'Cấu trúc chuẩn',
            structure: 'If + S + V2 / were, S + would / could + V-inf',
            exampleEn: 'If I lived in Boston, I would practice English every day.',
            exampleVi: 'Nếu tôi sống ở Boston, tôi sẽ luyện tiếng Anh mỗi ngày.',
          },
          {
            label: 'Cấu trúc lời khuyên kinh điển',
            structure: 'If I were you, I would + V-inf',
            exampleEn: 'If I were you, I would record myself reading aloud.',
            exampleVi: 'Nếu tôi là bạn, tôi sẽ tự ghi âm mình đọc thành tiếng.',
          },
        ],
        usages: [
          {
            title: 'Giả định trái với thực tế hiện tại',
            detailVi: 'Trong văn phong chuẩn và kỳ thi, động từ to-be trong mệnh đề If loại 2 luôn ưu tiên "were" cho mọi ngôi (kể cả I/he/she).',
            exampleEn: 'If she had more free time, she would learn Spanish too.',
            exampleVi: 'Nếu cô ấy có nhiều thời gian rảnh hơn, cô ấy sẽ học thêm tiếng Tây Ban Nha.',
          },
        ],
        commonMistakes: [
          {
            wrongEn: 'If I have a million dollars, I would travel around the world.',
            rightEn: 'If I had a million dollars, I would travel around the world.',
            noteVi: 'Mệnh đề chính dùng "would" nên mệnh đề If phải lùi về Quá khứ đơn ("had").',
          },
        ],
        sortOrder: 2,
        exercises: [
          {
            code: 'GRAM-EX-033',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn đáp án đúng cho câu đưa lời khuyên điều kiện loại 2:',
            sentenceEn: 'If I ______ you, I would focus on stressful vowel sounds first.',
            options: ['am', 'was been', 'were', 'will be'],
            correctAnswer: 'were',
            acceptedAnswers: ['were'],
            explanationVi:
              'Cấu trúc lời khuyên chuẩn ở điều kiện loại 2 là "If I were you, I would + V-inf".',
            relatedRuleVi: 'Dùng "were" cho mọi chủ ngữ trong mệnh đề If loại 2.',
            extraExampleEn: 'If I were you, I would take a short break.',
            extraExampleVi: 'Nếu tôi là bạn, tôi sẽ nghỉ giải lao một lát.',
            sortOrder: 1,
          },
          {
            code: 'GRAM-EX-034',
            questionType: GrammarExerciseType.FILL_BLANK,
            promptVi: 'Điền dạng đúng của động từ trong ngoặc:',
            sentenceEn: 'If we ______ (have) a bigger budget, we could hire another tutor.',
            correctAnswer: 'had',
            acceptedAnswers: ['had'],
            explanationVi:
              'Mệnh đề chính có "could hire" (giả định hiện tại) → mệnh đề If dùng Quá khứ đơn "had".',
            relatedRuleVi: 'Loại 2: If + V2/V-ed, S + would/could + V-inf.',
            extraExampleEn: 'If he knew her email, he would send the invitation.',
            extraExampleVi: 'Nếu anh ấy biết email của cô ấy, anh ấy sẽ gửi lời mời.',
            sortOrder: 2,
          },
          {
            code: 'GRAM-EX-035',
            questionType: GrammarExerciseType.ERROR_CORRECTION,
            promptVi: 'Sửa động từ ở mệnh đề chính cho khớp với điều kiện loại 2:',
            sentenceEn: 'If they lived closer, we will visit them every weekend. (Sửa từ "will")',
            correctAnswer: 'would',
            acceptedAnswers: ['would'],
            explanationVi:
              'Mệnh đề If chia Quá khứ đơn "lived" (giả định trái hiện tại), nên mệnh đề chính phải dùng "would" thay vì "will".',
            relatedRuleVi: 'Loại 2 dùng would/could + V-inf ở mệnh đề chính.',
            extraExampleEn: 'If I spoke French, I would apply for that role.',
            extraExampleVi: 'Nếu tôi biết nói tiếng Pháp, tôi sẽ ứng tuyển vị trí đó.',
            sortOrder: 3,
          },
          {
            code: 'GRAM-EX-036',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn đáp án hoàn chỉnh cho câu giả định loại 2:',
            sentenceEn: 'What ______ you do if you won a scholarship to study in the US?',
            options: ['will', 'would', 'did', 'have'],
            correctAnswer: 'would',
            acceptedAnswers: ['would'],
            explanationVi:
              'Mệnh đề If dùng "won" (V2 của win) → câu hỏi giả định loại 2 dùng "What would you do...?".',
            relatedRuleVi: 'Câu hỏi loại 2: What + would + S + V-inf + if + S + V2?',
            extraExampleEn: 'Where would you go if you had a month off?',
            extraExampleVi: 'Bạn sẽ đi đâu nếu bạn có một tháng nghỉ phép?',
            sortOrder: 4,
          },
        ],
      },
      {
        code: 'GRAM-L10',
        titleEn: 'Third Conditional',
        titleVi: 'Câu điều kiện loại 3',
        level: EnglishLevel.UPPER_INTERMEDIATE,
        summaryVi:
          'Diễn tả giả định trái với một sự việc ĐÃ xảy ra trong quá khứ (thường thể hiện sự tiếc nuối hoặc rút kinh nghiệm).',
        formulas: [
          {
            label: 'Cấu trúc chuẩn',
            structure: 'If + S + had + V3/V-ed, S + would / could + have + V3/V-ed',
            exampleEn: 'If I had checked the audio earlier, I would have noticed the noise.',
            exampleVi: 'Nếu tôi kiểm tra âm thanh sớm hơn, tôi đã nhận ra tiếng ồn rồi.',
          },
        ],
        usages: [
          {
            title: 'Rút kinh nghiệm / tiếc nuối về sự việc đã qua',
            detailVi: 'Cả hai vế đều nói về quá khứ không thể thay đổi được nữa.',
            exampleEn: 'They would have caught the flight if they had left ten minutes earlier.',
            exampleVi: 'Họ đã kịp chuyến bay nếu họ rời đi sớm hơn mười phút.',
          },
        ],
        commonMistakes: [
          {
            wrongEn: 'If I would have known, I would have helped you.',
            rightEn: 'If I had known, I would have helped you.',
            noteVi: 'Không đặt "would have" trong mệnh đề If — mệnh đề If loại 3 luôn dùng Quá khứ hoàn thành (had + V3).',
          },
        ],
        sortOrder: 3,
        exercises: [
          {
            code: 'GRAM-EX-037',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn đáp án đúng cho câu điều kiện loại 3:',
            sentenceEn: 'If she had practiced the presentation, she ______ much more confident yesterday.',
            options: ['would feel', 'will have felt', 'would have felt', 'had felt'],
            correctAnswer: 'would have felt',
            acceptedAnswers: ['would have felt'],
            explanationVi:
              'Mệnh đề If dùng "had practiced" và có "yesterday" → điều kiện loại 3, mệnh đề chính phải là "would have + V3" ("would have felt").',
            relatedRuleVi: 'Loại 3: If + had + V3, S + would have + V3.',
            extraExampleEn: 'We would have finished earlier if the internet had not dropped.',
            extraExampleVi: 'Chúng tôi đã xong sớm hơn nếu mạng không bị rớt.',
            sortOrder: 1,
          },
          {
            code: 'GRAM-EX-038',
            questionType: GrammarExerciseType.FILL_BLANK,
            promptVi: 'Điền động từ đúng ở mệnh đề If loại 3 (had + V3):',
            sentenceEn: 'If they ______ (test) the form before release, users would not have seen that bug.',
            correctAnswer: 'had tested',
            acceptedAnswers: ['had tested'],
            explanationVi:
              'Mệnh đề chính dùng "would not have seen" (loại 3) → mệnh đề If chia Quá khứ hoàn thành "had tested".',
            relatedRuleVi: 'Mệnh đề If loại 3 luôn là Quá khứ hoàn thành (had + V3/V-ed).',
            extraExampleEn: 'If I had saved a backup, I would not have lost the file.',
            extraExampleVi: 'Nếu tôi đã lưu bản sao lưu, tôi đã không mất tệp.',
            sortOrder: 2,
          },
          {
            code: 'GRAM-EX-039',
            questionType: GrammarExerciseType.ERROR_CORRECTION,
            promptVi: 'Sửa cụm sai trong mệnh đề If loại 3 sau:',
            sentenceEn: 'If I would have seen your message, I would have called back. (Sửa cụm "would have seen")',
            correctAnswer: 'had seen',
            acceptedAnswers: ['had seen'],
            explanationVi:
              'Trong tiếng Anh chuẩn không dùng "would have" ở mệnh đề If; phải đổi thành Quá khứ hoàn thành "had seen".',
            relatedRuleVi: 'If + S + had + V3 (tuyệt đối không dùng If + would have).',
            extraExampleEn: 'If he had read the instructions, he would have assembled it easily.',
            extraExampleVi: 'Nếu anh ấy đọc hướng dẫn, anh ấy đã lắp ráp nó dễ dàng.',
            sortOrder: 3,
          },
          {
            code: 'GRAM-EX-040',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn đáp án đúng diễn tả khả năng trong quá khứ:',
            sentenceEn: 'We ______ the contract if we had prepared a clearer proposal.',
            options: ['could win', 'could have won', 'can have won', 'had won'],
            correctAnswer: 'could have won',
            acceptedAnswers: ['could have won'],
            explanationVi:
              'Mệnh đề If dùng "had prepared" → mệnh đề chính loại 3 diễn tả khả năng dùng "could have + V3" ("could have won").',
            relatedRuleVi: 'could have + V3 = đáng lẽ đã có thể làm được gì trong quá khứ.',
            extraExampleEn: 'She could have scored 95 if she had spoken a bit louder.',
            extraExampleVi: 'Cô ấy đáng lẽ đã có thể đạt 95 điểm nếu nói to hơn một chút.',
            sortOrder: 4,
          },
        ],
      },
    ],
  },
  {
    code: 'GRP-STRUCTURES',
    nameEn: 'Passive Voice & Relative Clauses',
    nameVi: 'Câu bị động & Mệnh đề quan hệ',
    descriptionVi:
      'Nâng cấp câu văn học thuật, email công việc và diễn đạt mạch lạc hơn với câu bị động và mệnh đề quan hệ.',
    sortOrder: 4,
    lessons: [
      {
        code: 'GRAM-L11',
        titleEn: 'Passive Voice',
        titleVi: 'Câu bị động (Passive Voice)',
        level: EnglishLevel.INTERMEDIATE,
        summaryVi:
          'Nhấn mạnh vào hành động hoặc đối tượng chịu tác động thay vì người thực hiện hành động.',
        formulas: [
          {
            label: 'Hiện tại đơn bị động',
            structure: 'S + am / is / are + V3 / V-ed (+ by O)',
            exampleEn: 'Your recording is sent to Azure AI Speech for evaluation.',
            exampleVi: 'Bản ghi âm của bạn được gửi tới Azure AI Speech để đánh giá.',
          },
          {
            label: 'Quá khứ đơn bị động',
            structure: 'S + was / were + V3 / V-ed (+ by O)',
            exampleEn: 'The report was updated yesterday afternoon.',
            exampleVi: 'Bản báo cáo đã được cập nhật vào chiều hôm qua.',
          },
          {
            label: 'Bị động với động từ khuyết thiếu',
            structure: 'S + can / must / should / will + be + V3 / V-ed',
            exampleEn: 'Temporary audio files must be deleted after processing.',
            exampleVi: 'Các tệp âm thanh tạm phải được xóa sau khi xử lý.',
          },
        ],
        usages: [
          {
            title: 'Khi đối tượng nhận hành động quan trọng hơn chủ thể',
            detailVi: 'Rất phổ biến trong thông báo hệ thống, quy trình kỹ thuật, báo cáo công việc.',
            exampleEn: 'English is spoken in over fifty countries.',
            exampleVi: 'Tiếng Anh được nói ở hơn năm mươi quốc gia.',
          },
        ],
        commonMistakes: [
          {
            wrongEn: 'The email was send this morning.',
            rightEn: 'The email was sent this morning.',
            noteVi: 'Câu bị động luôn dùng quá khứ phân từ (V3: sent), không dùng nguyên mẫu (send).',
          },
        ],
        sortOrder: 1,
        exercises: [
          {
            code: 'GRAM-EX-041',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn dạng bị động Hiện tại đơn đúng:',
            sentenceEn: 'All passwords ______ securely with Argon2id before being stored.',
            options: ['hash', 'are hashed', 'is hashed', 'hashed'],
            correctAnswer: 'are hashed',
            acceptedAnswers: ['are hashed'],
            explanationVi:
              'Chủ ngữ "All passwords" là số nhiều và chịu tác động ("được băm") → dùng "are hashed".',
            relatedRuleVi: 'Bị động Hiện tại đơn: S (số nhiều) + are + V3/V-ed.',
            extraExampleEn: 'Fresh pastries are baked every morning.',
            extraExampleVi: 'Bánh ngọt mới được nướng mỗi sáng.',
            sortOrder: 1,
          },
          {
            code: 'GRAM-EX-042',
            questionType: GrammarExerciseType.FILL_BLANK,
            promptVi: 'Điền dạng bị động Quá khứ đơn (was/were + V3):',
            sentenceEn: 'This bridge ______ (build) in 1995.',
            correctAnswer: 'was built',
            acceptedAnswers: ['was built'],
            explanationVi:
              'Cây cầu không tự xây mà "được xây" vào năm 1995 (quá khứ); chủ ngữ số ít "This bridge" → "was built".',
            relatedRuleVi: 'Bị động Quá khứ đơn: was/were + V3 (build → built).',
            extraExampleEn: 'The office was renovated last year.',
            extraExampleVi: 'Văn phòng đã được cải tạo vào năm ngoái.',
            sortOrder: 2,
          },
          {
            code: 'GRAM-EX-043',
            questionType: GrammarExerciseType.ERROR_CORRECTION,
            promptVi: 'Sửa động từ bị sai phân từ trong câu bị động sau:',
            sentenceEn: 'The invitation should be send before Friday. (Sửa từ "send")',
            correctAnswer: 'sent',
            acceptedAnswers: ['sent'],
            explanationVi:
              'Sau "should be" ở thể bị động bắt buộc là V3; quá khứ phân từ của "send" là "sent".',
            relatedRuleVi: 'Modal verb + be + V3/V-ed.',
            extraExampleEn: 'The form must be completed online.',
            extraExampleVi: 'Biểu mẫu phải được hoàn thành trực tuyến.',
            sortOrder: 3,
          },
          {
            code: 'GRAM-EX-044',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn câu bị động đúng cho hành động đang diễn ra:',
            sentenceEn: 'Please wait a moment; your audio file ______ right now.',
            options: ['is processing', 'is being processed', 'was processed', 'processed'],
            correctAnswer: 'is being processed',
            acceptedAnswers: ['is being processed'],
            explanationVi:
              'Tệp âm thanh "đang được xử lý ngay lúc này" → dùng bị động Hiện tại tiếp diễn "is being processed".',
            relatedRuleVi: 'Bị động Hiện tại tiếp diễn: am/is/are + being + V3/V-ed.',
            extraExampleEn: 'A new feature is being tested by the QA team.',
            extraExampleVi: 'Một tính năng mới đang được đội QA kiểm thử.',
            sortOrder: 4,
          },
        ],
      },
      {
        code: 'GRAM-L12',
        titleEn: 'Relative Clauses: who, which, that',
        titleVi: 'Mệnh đề quan hệ (who / which / that / whose)',
        level: EnglishLevel.UPPER_INTERMEDIATE,
        summaryVi:
          'Nối hai câu đơn thành một câu ghép tự nhiên để bổ nghĩa cho danh từ chỉ người, vật hoặc sự sở hữu.',
        formulas: [
          {
            label: 'Đại từ quan hệ cơ bản',
            structure: 'who (người) | which (vật) | that (người hoặc vật – không dùng sau dấu phẩy) | whose (sở hữu)',
            exampleEn: 'The tutor who helped me yesterday gave very practical tips.',
            exampleVi: 'Người gia sư đã giúp tôi hôm qua đưa ra những mẹo rất thực tế.',
          },
          {
            label: 'Mệnh đề không xác định (có dấu phẩy)',
            structure: 'Danh từ riêng, who / which + ... (TUYỆT ĐỐI không dùng "that")',
            exampleEn: 'LinguaMate, which uses Azure AI Speech, gives detailed phoneme scores.',
            exampleVi: 'LinguaMate, vốn sử dụng Azure AI Speech, cung cấp điểm âm vị chi tiết.',
          },
        ],
        usages: [
          {
            title: 'Tránh lặp chủ ngữ thừa trong mệnh đề quan hệ',
            detailVi: 'Khi "who/which" đã làm tân ngữ hoặc chủ ngữ thay cho danh từ, không lặp lại "him/her/it" phía sau.',
            exampleEn: 'This is the book that I recommended to you.',
            exampleVi: 'Đây là cuốn sách mà tôi đã giới thiệu cho bạn.',
          },
        ],
        commonMistakes: [
          {
            wrongEn: 'Seattle, that is famous for tech companies, has rainy winters.',
            rightEn: 'Seattle, which is famous for tech companies, has rainy winters.',
            noteVi: 'Không bao giờ dùng "that" ngay sau dấu phẩy trong mệnh đề quan hệ không xác định.',
          },
        ],
        sortOrder: 2,
        exercises: [
          {
            code: 'GRAM-EX-045',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn đại từ quan hệ đúng để bổ nghĩa cho danh từ chỉ người:',
            sentenceEn: 'The engineer ______ designed this audio pipeline works in our team.',
            options: ['which', 'who', 'whose', 'where'],
            correctAnswer: 'who',
            acceptedAnswers: ['who'],
            explanationVi:
              '"The engineer" chỉ người và đứng làm chủ ngữ cho động từ "designed" nên dùng "who".',
            relatedRuleVi: 'Danh từ chỉ người + who + V.',
            extraExampleEn: 'Students who practice aloud improve much faster.',
            extraExampleVi: 'Những học viên luyện đọc thành tiếng tiến bộ nhanh hơn nhiều.',
            sortOrder: 1,
          },
          {
            code: 'GRAM-EX-046',
            questionType: GrammarExerciseType.FILL_BLANK,
            promptVi: 'Điền đại từ quan hệ chỉ sự sở hữu thích hợp:',
            sentenceEn: 'I met a learner ______ pronunciation score jumped from 65 to 90.',
            correctAnswer: 'whose',
            acceptedAnswers: ['whose'],
            explanationVi:
              '"pronunciation score" thuộc quyền sở hữu của "a learner" ("điểm phát âm của người học đó") → dùng "whose".',
            relatedRuleVi: 'Danh từ + whose + Danh từ (chỉ quan hệ sở hữu).',
            extraExampleEn: 'That is the company whose app won the design award.',
            extraExampleVi: 'Đó là công ty có ứng dụng đã giành giải thưởng thiết kế.',
            sortOrder: 2,
          },
          {
            code: 'GRAM-EX-047',
            questionType: GrammarExerciseType.ERROR_CORRECTION,
            promptVi: 'Sửa đại từ quan hệ sai đứng sau dấu phẩy trong câu sau:',
            sentenceEn: 'Our new office, that opened in May, has a quiet recording room. (Sửa từ "that")',
            correctAnswer: 'which',
            acceptedAnswers: ['which'],
            explanationVi:
              'Sau dấu phẩy (mệnh đề quan hệ không xác định) không được dùng "that"; vì "Our new office" chỉ vật nên sửa thành "which".',
            relatedRuleVi: 'Không dùng "that" sau dấu phẩy — dùng "which" cho vật, "who" cho người.',
            extraExampleEn: 'My laptop, which I bought in 2023, still runs fast.',
            extraExampleVi: 'Chiếc laptop của tôi, mà tôi mua năm 2023, vẫn chạy nhanh.',
            sortOrder: 3,
          },
          {
            code: 'GRAM-EX-048',
            questionType: GrammarExerciseType.MULTIPLE_CHOICE,
            promptVi: 'Chọn câu viết ĐÚNG ngữ pháp (không bị lặp tân ngữ thừa):',
            sentenceEn: 'Chọn câu mệnh đề quan hệ đúng nhất:',
            options: [
              'Here is the sentence which I practiced it yesterday.',
              'Here is the sentence which I practiced yesterday.',
              'Here is the sentence who I practiced yesterday.',
              'Here is the sentence whose I practiced yesterday.',
            ],
            correctAnswer: 'Here is the sentence which I practiced yesterday.',
            acceptedAnswers: ['Here is the sentence which I practiced yesterday.'],
            explanationVi:
              '"which" đã thay thế cho "the sentence" làm tân ngữ của "practiced", nên không được thêm "it" thừa và không dùng "who" cho vật.',
            relatedRuleVi: 'Không lặp lại đại từ tân ngữ (it/him/her/them) đã được đại từ quan hệ thay thế.',
            extraExampleEn: 'The vocabulary list that you shared is super helpful.',
            extraExampleVi: 'Danh sách từ vựng bạn chia sẻ cực kỳ hữu ích.',
            sortOrder: 4,
          },
        ],
      },
    ],
  },
];
