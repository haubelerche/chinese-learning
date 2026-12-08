# Nghiên cứu nguồn học tiếng Trung và thiết kế mở rộng nội dung

Ngày kiểm tra: **12/11/2026**, múi giờ UTC+7. Đối tượng: người Việt trưởng thành bắt đầu từ số 0; tiếng Trung phổ thông, chữ giản thể; ứng dụng ưu tiên chạy local.

## 1. Bối cảnh và kết luận thiết kế

**Khuyến nghị: dùng đề cương chính thức làm bản đồ phạm vi, tự biên soạn bài học tiếng Việt theo nhiệm vụ giao tiếp, nhập dữ liệu mở có nguồn gốc rõ ràng, và dùng AI để hướng dẫn trong phạm vi đã kiểm soát.** Không có một kho trực tuyến duy nhất đồng thời cung cấp giáo trình hoàn chỉnh, nội dung Việt ngữ đã duyệt, audio có quyền tái sử dụng, viết tay và nhãn lỗi phát âm đáng tin cậy.

Khảo sát này lập **53 hồ sơ nguồn/tài nguyên**, gồm chuẩn thi, giáo trình, khóa học, đọc–nghe, từ điển, dữ liệu chữ, công cụ và corpus tiếng nói. Đây là khảo sát có chọn lọc theo các nhóm chức năng, **không phải tuyên bố đã đọc mọi giáo trình trên Internet**. Với sách thương mại, phạm vi kiểm tra chủ yếu là mô tả/mục lục/tài nguyên công khai của nhà xuất bản; không có quyền truy cập toàn bộ sách trả phí trong phiên này.

Các đầu ra:

- [Danh mục máy đọc được](../content/research/source-catalog.json): URL, phiên bản, phạm vi kiểm tra, điều kiện sử dụng, ưu tiên và phần chưa rõ của từng nguồn.
- [Khung nội dung ngày 15–90](../content/research/curriculum-15-90.json): đề xuất nội dung và tiêu chí đầu ra; không phải chứng nhận đạt HSK.
- [Bài mẫu “Chọn đồ uống”](../content/research/sample-unit-drinks.json): nội dung nguyên bản dạng nháp, bài tập, hội thoại và rubric.
- [Bản bài mẫu để đọc](research/2026-11-12/SAMPLE_LESSON.md): hội thoại, giải thích và hướng dẫn luyện cho người học/người biên tập.
- [Bằng chứng đề cương](research/2026-11-12/README.md): PDF chính thức, checksum và phạm vi đã đọc.

Dữ liệu trong `content/research/` là **hồ sơ biên soạn**, chưa được loader hiện tại nhập vào bài học hoặc cơ sở dữ liệu người học.

## 2. Vấn đề thực tế trong dự án

Đã đọc `src/content/schema.ts`, `src/content/build.ts`, `src/server/ai/tutor.ts`, `src/lib/zh.ts`, nội dung nhập môn và các tài liệu kiến trúc. Các kết luận dưới đây dựa trên mã nguồn; không phải kết quả chạy lại benchmark model.

| Quan sát | Hệ quả | Hành động đề xuất |
|---|---|---|
| `loadRawContent()` chỉ đọc `content/starter/` | Tạo thêm thư mục nội dung chưa làm xuất hiện bài mới trong app | Thêm cơ chế content pack, version và import có kiểm tra trước khi mở rộng |
| `CurriculumVersion/CurriculumItem` có trong tài liệu; chưa thấy triển khai bảng qua tìm kiếm schema DB | Không thể coi pipeline HSK đã tồn tại chỉ vì tài liệu đã mô tả | Kiểm migration/schema thực tế, bổ sung và kiểm thử mapping |
| `checkChinese()` sinh Pinyin bằng `pinyin-pro` | Đối chiếu tự động chưa phải duyệt âm đọc theo nghĩa/ngữ cảnh | Ưu tiên mục từ/phrase đã duyệt; fallback phải có provenance và mức tin cậy |
| Tập known trộn từ, chữ và mục của bài hiện tại; tokenizer max-match chỉ dựa trên tập được phép | Một từ ghép mới có thể bị tách thành các chữ đã biết và vượt kiểm tra | Tách bằng từ điển rộng trước, kiểm word/sense sau; phân biệt introduced và mastered |
| ItemSkill gồm recognition, meaning, reading, listening, writing, usage | Chưa có bằng chứng độc lập cho nói/phát âm trong sáu loại thẻ | Thêm speaking evidence/rubric; không ép transcript đúng thành điểm phát âm |
| Nội dung mới mặc định draft; người duyệt chưa có | Số lượng bài tập và schema hợp lệ không chứng minh chất lượng sư phạm | Theo dõi độ phủ đã duyệt và lỗi nội dung, ngoài số lượng item |
| Hint AI đã tắt mặc định | Phù hợp với kết quả lộ đáp án đã ghi nhận | Giữ hint soạn sẵn; không bật lại chỉ vì prompt mới có vẻ tốt hơn |

Ví dụ rủi ro tokenizer: biết 东 và 西 riêng không chứng minh hiểu 东西 với nghĩa “đồ vật”; kiểm chữ đơn không đủ xác nhận biết từ. Danh sách từ được giới thiệu trong bài cũng không chứng minh người học đã nhớ chúng.

## 3. Phân biệt chuẩn năng lực, đề cương và giáo trình

### 3.1. Những điểm đã xác minh

**GF 0025-2021** là chuẩn năng lực quốc gia với ba bậc, chín cấp, mô tả nghe, nói, đọc, viết, dịch và các thành phần ngôn ngữ. Nó không đồng nhất với mọi phiên bản danh mục HSK được lưu hành trên mạng. [Bộ Giáo dục Trung Quốc](https://hudong.moe.gov.cn/jyb_xwfb/gzdt_gzdt/s5987/202103/t20210329_523304.html).

**PDF HSK 3.0 đang được trang chính thức liên kết** có bìa ghi phát hành 11/2025 và hiệu lực 07/2026. Đã tải bản 406 trang, đọc bìa/mục lục và kiểm mẫu bảng từ. Các phần gồm nhiệm vụ, chủ đề, từ vựng, chữ nhận đọc, chữ viết và ngữ pháp. Chưa rà từng dòng hoặc xác nhận toàn bộ danh mục. [Trang đề cương chính thức](https://www.chinesetest.cn/syllabus).

**Thông báo triển khai kỳ thi toàn cầu ghi 13/12/2026.** Tính đến ngày khảo sát, đây còn là ngày tương lai; không viết rằng tất cả kỳ thi hiện tại đã chuyển sang HSK 3.0. [Thông báo CTI](https://old.chinesetest.cn/gonewcontent.do?flag=kdnew&id=51336883).

Vì vậy, lưu riêng:

```text
frameworkVersion       = gf0025-2021
examSyllabusVersion    = hsk3-2025-11
sourceSnapshotSha256   = hash của PDF thực tế
syllabusEffectiveMonth = 2026-07
announcedExamStartDate = 2026-12-13
contentPackVersion     = vi-beginner-<revision>
```

Một URL có thể thay nội dung mà không đổi tên file. Dùng checksum để định danh snapshot; tên “1219.pdf” và metadata PDF không đủ xác định phạm vi cập nhật.

### 3.2. Nguyên tắc nhập đề cương

Bảng PDF có watermark, ô xuống dòng, chú thích cấp trong ngoặc và nghĩa/từ loại được mở rộng ở cấp sau. Không nhập bằng một regex coi mỗi dòng là một từ. Giữ `rawLevelLabel`, `sourceOrdinal`, `sourcePage`, `surfaceForm`, `sense`, `introducedAtLevel` và `additionalUsageLevels`; không bỏ số phân biệt mục từ hoặc dấu chú thích trước khi hiểu cấu trúc.

Quy trình đề xuất: lưu snapshot → trích theo cột/tọa độ → kiểm từng cấp và các trường hợp nhiều dòng → người rà đối chiếu → kiểm tổng mục/mục trùng → nhập staging → báo cáo độ phủ → phát hành. Nếu chưa có quyền tái phân phối hoặc cấu trúc chưa chắc chắn, chỉ lưu đối chiếu/metadata và liên kết.

Không gắn nhãn “đạt HSK 1/2” cho khung 90 ngày bên dưới. Số đếm phải tính từ danh mục đúng phiên bản đã được rà; tiến độ học phải xét nghe–nói–đọc–viết, không chỉ hoàn tất danh sách từ.

## 4. Giáo trình và khóa học nên tham khảo

Bảng đánh giá này là **nhận định thiết kế của dự án**, dựa trên mô tả công khai; không phải thử nghiệm so sánh hiệu quả học tập.

| Nguồn | Vai trò phù hợp | Cách dùng cho ứng dụng | Giới hạn |
|---|---|---|---|
| [新HSK教程 / New HSK Course](https://2u4u.fltrp.com/c/2025-11-15/540051.shtml) — FLTRP/CTI | Trục tham khảo HSK 3.0 | Đối chiếu cấu trúc mục tiêu, tình huống, luyện tập, học liệu đa phương thức | Thương mại; thông báo toàn bộ series không xác nhận mọi cuốn đã sẵn bán |
| [Chinese Unlocked](https://www.blcup.com/EnPInfo/index/14364) — BLCUP | Trục tham khảo mới theo HSK 3.0 | So sánh tiến trình giao tiếp và phân bố kỹ năng; tập 1 có ISBN 9787561970256, xuất bản 08/2026 | Không đồng nhất với HSK Standard Course cũ |
| [HSK Standard Course](https://www.blcup.com/EnSeriesBook/index/8) | Tham khảo hệ HSK sáu cấp cũ | Tìm cách chia bài và bài luyện, rồi tự soạn theo version mục tiêu | Không tự chuyển nhãn cấp cũ sang 3.0 |
| [Developing Chinese, bản 3](https://www.blcup.com/EnPInfo/index/13403) | Kiến trúc kỹ năng | Tham khảo cách tách tổng hợp/nghe/nói/đọc/viết và vòng viết–phản hồi | Không cần sao chép toàn bộ tiến độ một khóa đại học |
| [New Practical Chinese Reader, bản 3](https://www.blcup.com/EnPInfo/index/13639) | Tình huống nối tiếp và giao tiếp | Xây nhân vật, mục đích giao tiếp, nội dung cũ xuất hiện lại | Có tài sản chỉ cho đọc online, không tải |
| [汉语教程 / Chinese Course](https://www.blcup.com/EnPInfo/index/8648) — bộ Hán ngữ | Nền tảng âm, từ, cấu trúc | Tham khảo trình tự bài nhập môn, xác định đúng bản và tập | Không tự gắn nội dung bản cũ với HSK 3.0 |
| [博雅汉语 / Boya Chinese](https://hanyu.pku.edu.cn/xzky/kycg/366311.htm) | Tổng hợp, nghe–nói, đọc–viết | Đối chiếu cách các nhánh kỹ năng phối hợp hoặc dùng riêng | Đã đọc giới thiệu tại PKU, chưa đọc trọn từng tập |
| [Integrated Chinese](https://cdn.cheng-tsui.com/resources) | Đối chiếu chương trình giao tiếp | Người biên tập tham khảo tài nguyên chính thức, xác định edition | Đường dẫn cũ có thể chuyển; học liệu số hiện được chuyển sang FluencyLink |
| [MIT OCW Chinese I Regular](https://www.ocw.mit.edu/courses/21g-101-chinese-i-regular-fall-2014/) | Mục tiêu nhập môn, đánh giá nói | Tham khảo cách thiết kế phỏng vấn và bài thực hành | Chọn Regular cho người mới; không mặc định khóa Streamlined phù hợp người từ số 0 |
| [Chinese for Beginners — Peking University](https://www.coursera.org/learn/learn-chinese) | Các nhiệm vụ đời sống đầu tiên | Tham khảo thứ tự tình huống và hướng dẫn người mới | Quyền xem khóa không phải quyền nhập video/phụ đề |
| [OpenLearn — Getting started with Chinese 1](https://www.open.edu/openlearn/mod/oucontent/view.php?id=108532&section=_unit1.1) | Khóa nhập môn công khai | Tham khảo tổ chức kiến thức cho người mới | Chưa kiểm giấy phép từng tài sản để nhập |
| [Yoyo Chinese](https://yoyochinese.com/) | Phát âm và bài học ngắn | Tham khảo khẩu hình, bảng Pinyin, luyện theo câu | Không lấy cam kết marketing làm dữ liệu hiệu quả |
| [Chinese Zero to Hero](https://www.chinesezerotohero.com/) | Video giải thích và ôn ngữ pháp | Tham khảo cách giải nghĩa, liên kết học thêm | Cần kiểm version cho từng khóa |
| [HuayuWorld](https://www.huayuworld.org/), [TBCL/COCT](https://coct.naer.edu.tw/), [TOCFL](https://tocfl.edu.tw/tocfl/) | Nhánh Hoa ngữ Đài Loan | Giữ thành nhánh locale/chuẩn riêng nếu cần | Không trộn phồn thể, âm đọc vùng và HSK trong cùng item không ghi nguồn |

Một điểm hữu ích cho người Việt: FLTRP đã công bố hợp tác xuất bản **New HSK Course bản Việt ngữ** ngày 03/04/2026. Đây là đầu mối để theo dõi tài liệu Việt ngữ được ủy quyền; thông báo không chứng minh bộ sách đã phát hành đầy đủ hoặc cấp quyền tích hợp ứng dụng. [Thông báo FLTRP](https://www.fltrp.com/c/2026-04-03/541482.shtml).

### 4.1. Đọc, nghe và ngữ pháp bổ sung

Hai ứng viên bổ sung là [A Course in Contemporary Chinese — NTNU](https://web.mtc.ntnu.edu.tw/eng/book/A_Course_in_Contemporary_Chinese.html) cho nhánh Đài Loan và [Modern Mandarin Chinese Grammar — Routledge](https://www.routledge.com/link/link/p/book/9781032370514) cho người biên tập ngữ pháp. Đã tìm thấy metadata từ nguồn chính thức nhưng mở trực tiếp lần lượt gặp 502/403; hồ sơ giữ `unverified`, chưa dùng như nội dung được xác minh.

| Nhóm | Nguồn đã khảo sát | Điều nên học từ nguồn | Quyết định |
|---|---|---|---|
| Truyện phân cấp | [Du Chinese](https://duchinese.net/), [Mandarin Companion](https://mandarincompanion.com/) | Từ vựng kiểm soát, cốt truyện duy trì động lực, tra cứu trong ngữ cảnh | Tự viết truyện cho dự án; liên kết nguồn ngoài |
| Bài đọc ngắn | [Mandarin Bean](https://mandarinbean.com/) | Đọc/nghe có transcript và giải nghĩa | Miễn phí học không đồng nghĩa quyền sao chép |
| Đọc tin tức | [The Chairman’s Bao](https://www.thechairmansbao.com/) | Bài hiểu ý, từ vựng theo chủ đề | Dùng làm tham khảo cho giai đoạn vốn từ lớn hơn |
| Audio tình huống | [ChinesePod](https://chinesepod.com/), [ChineseClass101](https://www.chineseclass101.com/) | Hội thoại phân đoạn, luyện đáp lời và nghe lại theo câu | Không đưa audio thương mại vào cache của app |
| Học liệu trẻ em | [Sinolingua Reading Tree](https://www.sinolingua.com.cn/whhs/1.html) | Chu trình nghe/đọc–kể lại–hoạt động | Chỉ tham khảo phương pháp, điều chỉnh chủ đề cho người lớn |
| Ngữ pháp | [Chinese Grammar Wiki](https://resources.allsetlearning.com/chinese/grammar/), [DigMandarin](https://www.digmandarin.com/) | Danh mục mẫu câu và giải thích lỗi | AllSet trả 403 trong phiên này: giữ chưa xác minh, không nhập qua mirror |

Không dùng cỡ thư viện hay số lượt tải như thước đo chất lượng sư phạm. Với từng nguồn, đánh giá mẫu bài theo độ tự nhiên, mức từ mới, chất lượng audio, khả năng giải thích bằng tiếng Việt và quyền sử dụng.

## 5. Dữ liệu nào có thể tích hợp

“Đã đọc trang nguồn”, “đã kiểm nội dung” và “được phép tái sử dụng” là ba trạng thái riêng. Chính sách dưới đây là quy tắc tiếp nhận tài sản của dự án; chưa xác nhận quyền cho mọi asset chỉ từ tên nguồn.

| Tài sản | Kết quả kiểm tra | Điều kiện trước khi nhập |
|---|---|---|
| [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) | Trang tải hiện ghi **CC BY-SA 4.0** | Pin gói tải, giữ tác giả/nguồn/license và thay đổi; kiểm nghĩa theo ngữ cảnh. Dùng gói export được công bố thay vì crawl giao diện MDBG |
| [Unihan](https://www.unicode.org/license.txt) | Unicode License V3 | Giữ thông báo license và version; chỉ dùng thuộc tính đúng nghĩa |
| [Make Me a Hanzi](https://raw.githubusercontent.com/skishore/makemeahanzi/master/COPYING) | dictionary: LGPL-3.0-or-later; graphics: Arphic Public License | Theo dõi hai lớp riêng, giữ notice/source cần thiết; kiểm license gói stroke thực dùng |
| [Tatoeba](https://tatoeba.org/en/terms_of_use) | Câu chữ mặc định CC BY 2.0 FR; có lựa chọn CC0; audio có giấy phép riêng | Lưu sentence ID, chủ sở hữu câu, người dịch, audio author và license từng asset; loại audio chưa có quyền rõ |
| [MIT OCW](https://ocw.mit.edu/pages/privacy-and-terms-of-use/) | Điều khoản site CC BY-NC-SA 4.0, có ngoại lệ | Kiểm từng tài sản; nhánh phi thương mại có điều kiện, không mặc định phù hợp sản phẩm thương mại |
| Sách, podcast, graded readers thương mại | Không xác định được giấy phép mở | Tham khảo/liên kết; muốn nhập nội dung, audio hoặc xây RAG từ sách thì cần quyền phù hợp |

Nghĩa tiếng Việt do biên tập viên tự viết phải ghi rõ là nội dung của dự án. Nếu đó là bản dịch hoặc chuyển thể trực tiếp từ nguồn có ShareAlike, không đổi nhãn thành “nguyên bản” để loại nghĩa vụ của nguồn.

Unihan là dữ kiện ký tự, không phải giáo trình hoặc từ điển Trung–Việt hoàn chỉnh. Phải phân biệt bộ thủ tra cứu, thành phần cấu tạo, thành phần gợi âm và lịch sử chữ. Tài liệu Unicode mô tả việc lưu thuộc tính và nguồn cho các khẳng định về chữ. [UAX #38](https://www.unicode.org/reports/tr38/).

## 6. Thiết kế nội dung học và ôn tập

### 6.1. Đơn vị biên soạn

Đề xuất mỗi unit có một nhiệm vụ giao tiếp, 4–8 từ mới, 1–2 mẫu câu, 2–4 chữ trọng tâm viết, một hội thoại và một bài đọc ngắn. Đây là **giới hạn biên soạn ban đầu**, phải điều chỉnh bằng thời gian học và backlog thực tế, không phải định mức nghiên cứu đã chứng minh.

Mỗi mục từ cần: chữ giản/phồn theo locale, Pinyin từ điển, cách đọc trong câu, nghĩa Việt theo sense, từ loại, lượng từ/collocation khi liên quan, nguồn, người duyệt và phiên bản. Mỗi câu cần tokenization đã rà, từ mới có gloss, grammar IDs, audio ID và trạng thái duyệt độc lập.

Một bài học không hoàn thành chỉ vì đọc xong. Chu trình đề xuất: nghe mẫu → hiểu nghĩa → phân biệt → nhớ lại → viết không mẫu → dùng trong câu → đáp lời trong tình huống → kiểm tra chuyển giao.

### 6.2. Bằng chứng theo kỹ năng

| Năng lực | Bài luyện phù hợp | Điều kiện để dùng làm bằng chứng |
|---|---|---|
| Nhận diện chữ | Chọn giữa chữ gần hình | Đáp án chưa được lộ qua gợi ý |
| Nghĩa từ | Gợi nghĩa trong ngữ cảnh mới | Không chỉ nhớ vị trí đáp án |
| Đọc | Đọc câu ngắn không Pinyin, hiểu ý | Đếm hỗ trợ đã dùng; biết chữ chưa đồng nghĩa hiểu câu |
| Nghe | Nghe câu rồi chọn ý/điền thông tin | Ẩn transcript trước trả lời; playback thành công |
| Viết chữ | Nhớ chữ từ nghĩa hoặc âm rồi viết | Không có nét mẫu; tự đánh giá phải ghi nguồn tự đánh giá |
| Viết câu | Truyền đạt ý bằng mẫu đã học | Chấp nhận nhiều câu đúng, sửa tối thiểu và yêu cầu viết lại |
| Nói giao tiếp | Hoàn thành ý định, nghe và đáp lời | Transcript có thể hỗ trợ đánh giá nội dung; phát âm đánh giá riêng |
| Phát âm | Nghe phân biệt, đọc/nhại, thu âm đối chiếu | Chưa có assessor đáng tin thì không phát sinh điểm số chắc chắn |

Giữ FSRS cho lịch ôn theo năng lực đã có. Không thêm lịch cố định 1–3–7–14 ngày chạy song song và ghi đè FSRS. Có thể dùng các mốc đó làm **kiểm tra nhớ lại trì hoãn trong đánh giá**, tách khỏi thẻ luyện hằng ngày. [Dự án ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs).

Ưu tiên thẻ đến hạn trước nội dung mới; khi ôn vượt ngân sách thời gian, giảm từ mới và hiển thị lựa chọn cho người học. Từ cần xuất hiện lại trong câu và mục đích giao tiếp khác, thay vì chỉ sinh thêm biến thể cùng đáp án.

### 6.3. Lộ trình đề xuất ngày 15–90

| Giai đoạn | Chủ đề trọng tâm | Nhiệm vụ đầu ra | Đánh giá |
|---|---|---|---|
| 15–21 | Đồ uống, chọn lựa, lịch sự | Hỏi người khác muốn uống gì và xác nhận lựa chọn | Nghe ý chính; đóng vai 4 lượt; nhớ viết chữ mục tiêu |
| 22–28 | Ngày, giờ, lịch cá nhân | Nói/hiểu giờ hẹn đơn giản | Bài nghe thời gian và lịch hẹn chưa gặp |
| 29–35 | Địa điểm, 在, 哪里 | Hỏi và trả lời người/vật ở đâu | Đổi người, địa điểm và thứ tự hội thoại |
| 36–42 | Đồ vật, mua hàng, số tiền | Hỏi giá, lượng, chọn món | Luyện hiểu số; nhiệm vụ mua đồ có lựa chọn mới |
| 43–49 | Ăn uống, thích/không thích | Gọi món và nêu sở thích | Hiểu phủ định; viết ghi chú ngắn |
| 50–56 | Gia đình, người quen, học tập | Giới thiệu người và sinh hoạt | Đoạn nói ngắn; câu hỏi tiếp nối |
| 57–63 | Thời tiết và kế hoạch | Điều chỉnh kế hoạch theo thông tin nghe | Nghe chuyển giao; câu nối có kiểm soát |
| 64–70 | Đi lại, chỉ đường | Hỏi đường và nhắc lại chỉ dẫn | Sơ đồ mới, không đo trí nhớ câu cũ |
| 71–77 | Thói quen và trình tự | Mô tả một ngày | Đọc và viết chuỗi hoạt động |
| 78–84 | Sự việc/kinh nghiệm đơn giản | Kể việc đã làm theo mẫu đã duyệt | Chỉ mở điểm ngữ pháp khi đủ prerequisites |
| 85–90 | Tổng hợp các tình huống | Tự giới thiệu, hẹn, mua, hỏi đường | Đề giữ kín, báo cáo từng kỹ năng |

Các tuần là khung tổ chức; người học có thể kéo dài. “Ngày 90” không đồng nghĩa đạt một cấp thi. Chi tiết nằm trong JSON, các grammar mapping HSK vẫn chưa được xác minh.

### 6.4. Đánh giá tháng

Báo cáo nên có: số mục đã tiếp xúc; số mục nhớ lại sau trì hoãn; độ chính xác theo dạng bài; tỷ lệ dùng hint; nghe với/không transcript; viết nhớ hình; nhiệm vụ nói hoàn thành; lỗi lặp lại; số mẫu quan sát và mức thiếu dữ liệu.

Dành bộ câu/tình huống chưa gặp cho đánh giá, tách khỏi prompt/RAG luyện tập. Kết quả nói tự đánh giá phải ghi là tự đánh giá. Không xuất điểm tổng hợp 0–100 khi nói chưa có bằng chứng; có thể hiển thị “chưa đủ dữ liệu”.

## 7. Nghe, nói và dạy phát âm trên máy local

### 7.1. Lựa chọn kỹ thuật

Tài liệu dự án ghi RTX 4060 Laptop 8 GB, RAM 24 GB, LLM ở context 6144 và phản hồi khoảng 8–13,5 giây. Đây là số đo đã được dự án ghi lại, **không phải benchmark mới của khảo sát**.

| Thành phần | Ưu tiên khảo sát | Vai trò | Điều chưa được đo |
|---|---|---|---|
| ASR | [SenseVoiceSmall](https://github.com/QwenAudio/SenseVoice) và [faster-whisper](https://github.com/SYSTRAN/faster-whisper) | Chuyển giọng nói thành văn bản để hội thoại | CER, lỗi số/tên riêng, độ trễ với giọng người Việt trên CPU máy này |
| TTS CPU | [MeloTTS](https://github.com/myshell-ai/MeloTTS) | Đọc câu tutor ngắn | README nói CPU realtime; vẫn phải đo và nghe rà Mandarin |
| TTS theo lô | [Qwen3-TTS 0.6B](https://github.com/QwenLM/Qwen3-TTS) | Sinh audio bài học, lưu cache | Tính đúng âm/biến điệu, VRAM, tốc độ thực tế |
| TTS nhỏ dự phòng | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) | Ứng viên để so sánh | Cần pin giọng và frontend Mandarin cụ thể; chưa lựa chọn |
| Phân tích cao độ | [Praat](https://praat.org/manual/Intro_4_2__Configuring_the_pitch_contour.html) | Đồ thị phản hồi tham khảo | Lỗi F0 với nhiễu, giọng trầm/cao, thanh 3 giọng creaky |
| Căn chỉnh âm thanh | [Montreal Forced Aligner](https://montreal-forced-aligner.readthedocs.io/en/latest/user_guide/workflows/alignment.html) | Tìm khoảng từ/âm vị khi đã biết transcript | Sai lệch alignment ở phát âm người mới |
| Assessor cloud tùy chọn | [Microsoft pronunciation assessment](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment) | Phương án đối chứng tương lai | Chưa xác minh locale/tính năng cụ thể; ngoài cấu hình local hiện tại |

Giấy phép **SenseVoice code và model weights khác nhau**: README hiện ghi code MIT, official weights theo thỏa thuận model FunASR; bản chuyển đổi bên thứ ba có thể khác. Không ghi chung “MIT nên mọi checkpoint dùng được”.

Không ưu tiên fine-tune ASR/TTS trong giai đoạn đầu. [AISHELL-1](https://www.openslr.org/33/) và [WenetSpeech](https://github.com/wenet-e2e/WenetSpeech) là corpus nghiên cứu tiếng nói, không phải giáo trình và không cung cấp sẵn nhãn lỗi phát âm người Việt phù hợp bài học. AISHELL có mô tả quyền dùng cần đối chiếu gói license; WenetSpeech có quy trình thỏa thuận tải riêng.

### 7.2. Luồng hội thoại khả thi

```text
Nhấn nói → thu âm → kiểm tín hiệu/VAD → ASR
→ người học sửa transcript nếu cần
→ đối chiếu nhiệm vụ + từ/mẫu câu được phép
→ LLM trả câu ngắn → hậu kiểm → TTS hoặc câu mẫu đã cache
→ phản hồi một lỗi chính → nói lại bằng biến thể
```

Bắt đầu bằng push-to-talk, một lượt ngắn, một request đang xử lý. Với độ trễ LLM đã ghi nhận, chưa nên mô tả sản phẩm là hội thoại giọng nói thời gian thực. Dùng câu chào/xác nhận đã duyệt để giảm những lượt không cần LLM.

Giữ LLM trên GPU; thử ASR/TTS CPU; sinh audio bài học ngoài phiên tương tác. Chi phí độ trễ cần đo đủ: kết thúc thu âm + ASR + chờ hàng đợi + LLM + bắt đầu TTS. Tối ưu riêng tốc độ model không bảo đảm trải nghiệm nhanh.

Audio phải ghi `voiceId/modelVersion/textHash/isSynthetic/reviewStatus`. Thay lời thoại, Pinyin mục tiêu hoặc model phải vô hiệu cache tương ứng. Có giọng `zh-CN` trên trình duyệt chưa chứng minh chạy offline; có engine dùng mạng, cần thử khi ngắt mạng.

### 7.3. Không đánh đồng transcript, cao độ và phát âm

ASR trả đúng chữ chỉ là bằng chứng hệ thống nhận được nội dung. Ngay cả dịch vụ chuyên dụng cũng dùng model đánh giá khác model STT thông thường. Không chuyển độ giống transcript thành điểm thanh điệu.

Đồ thị F0 cần tách phần có tiếng, căn âm tiết, chuẩn hóa theo người nói và xét biến điệu, thanh nhẹ, nhịp câu. Không so trực tiếp Hz với một giọng mẫu rồi kết luận sai. Khi nhiễu hoặc tracking không ổn định, hiển thị “chưa phân tích được”.

Bộ kiểm thử đầu tiên nên là tập thu có đồng ý của người nói, gồm giọng Việt ở nhiều mức, nhiều thiết bị và phòng. Hai người có năng lực chuyên môn chấm độc lập; ghi mức bất đồng. Đánh giá assessor theo lỗi cụ thể và độ tin cậy trước khi dùng điểm để cập nhật mastery.

## 8. Gia sư AI dựa trên học liệu đã duyệt

Đề xuất khởi đầu bằng truy vấn SQLite theo lesson/grammar/mistake ID; chưa cần vector database. Kho tri thức gồm giải thích tiếng Việt, câu ví dụ và quy tắc sửa lỗi đã có quyền sử dụng và được duyệt.

| Tác vụ | Dữ liệu đầu vào | Ràng buộc đầu ra |
|---|---|---|
| Giải thích | Grammar ID, câu đang học, lỗi gần đây | Một giải thích ngắn, một ví dụ hợp lệ, source IDs tồn tại |
| Sửa câu | Ý định, câu của người học, mẫu đã học | Sửa tối thiểu, giữ ý, giải thích và bài thử lại |
| Hội thoại | Scenario state, allowed words/grammar, mục tiêu | Một câu phù hợp trạng thái; giới hạn độ dài; có đường lui khi không hợp lệ |
| Mẹo nhớ | Dữ kiện chữ có nguồn | Ghi rõ mẹo nhớ; không tự biến thành nguồn gốc lịch sử |
| Hint | Hint đã biên soạn theo bài | Không đưa answer key vào truy vấn mở; hint AI vẫn tắt mặc định |

RAG không giải quyết được việc học liệu sai hoặc nguồn không có quyền. Một `sourceId` hợp lệ cũng không chứng minh nguồn hỗ trợ câu trả lời; cần lưu đoạn/record hỗ trợ và kiểm nội dung.

Khi phản hồi vượt vốn từ: thử sửa một lần với ngân sách giới hạn; vẫn thất bại thì dùng câu mẫu đã duyệt hoặc chuyển sang giải thích tiếng Việt. Nhãn “chưa kiểm chứng” là thông tin hữu ích, nhưng không đủ làm cơ chế bảo đảm độ khó cho người mới.

Phân tách nội dung truy hồi như dữ liệu, không coi chỉ dẫn nằm trong tài liệu là system prompt. Không cho output AI ghi thẳng vào Attempt, ReviewCard hoặc mastery. Duy trì ranh giới hiện có của ứng dụng.

## 9. Quy trình xuất bản nội dung và tiêu chí chấp nhận

### 9.1. Hợp đồng dữ liệu

Mở rộng schema theo migration, không chèn trường tùy ý rồi tin rằng Zod giữ lại:

- `SourceSnapshot`: URL, thời điểm, SHA256, license evidence, phạm vi sử dụng.
- `CurriculumMapping`: standard/version, cấp, source ordinal/page, trạng thái đối chiếu.
- `LexemeSense`: từ, nghĩa trong ngữ cảnh, âm đọc, provenance.
- `ContentRevision`: stable ID, revision, tác giả, người rà, trạng thái.
- `AudioAsset`: transcript, giọng/model, loại tổng hợp/người thật, license, kết quả nghe rà.
- `SpeakingEvidence`: task, audio/transcript reference, rubric, evaluator, confidence, không trộn với điểm phát âm.
- `AssessmentPool`: phiên bản đề, mức tiếp xúc, tách khỏi nội dung luyện.

Không đổi stable ID khi sửa lỗi chính tả nội dung. Nếu mục tiêu/nghĩa thay đổi thực chất, tạo revision có quy tắc tương thích hoặc item mới; giữ lịch sử người học.

### 9.2. Các cổng chất lượng

| Cổng | Điều kiện xuất bản |
|---|---|
| Nguồn | Có URL/asset ID, snapshot và quyết định sử dụng; không còn unknown đối với asset cần phân phối |
| Ngôn ngữ | Nghĩa Việt, câu, Pinyin, đa âm, lượng từ và ngữ pháp được rà |
| Độ khó | Tokenization đầy đủ; từ ngoài tập học có gloss; không chỉ kiểm từng chữ |
| Bài tập | Đáp án không mơ hồ; chấp nhận biến thể đúng; distractor tự nhiên; hint không lộ đáp án |
| Âm thanh | Bản thu phát được, đúng transcript, tốc độ và âm đọc được nghe rà |
| Đánh giá | Pool chưa gặp; không lẫn tự đánh giá với chấm khách quan |
| Kỹ thuật | Schema, referential integrity, prerequisites, item ID, migration và content build đạt |
| Vận hành | Mất Ollama/STT/TTS vẫn học được; không ghi điểm cho audio bị bỏ qua |

Mẫu JSON đi kèm còn `draft` và audio `not_recorded`; không được nâng thành reviewed vì validation cú pháp hoặc Pinyin tự động chạy qua.

## 10. Khuyến nghị triển khai theo khả năng mở rộng, độ tin cậy và độ trễ

| Quyết định | Khả năng mở rộng | Độ tin cậy | Độ trễ/chi phí | Đề xuất |
|---|---|---|---|---|
| Sinh toàn bộ bài bằng LLM khi người học mở | Nội dung tăng nhanh, khó quản revision | Khó giữ chuẩn nghĩa, âm và trình độ | Mỗi bài phụ thuộc GPU; phải sửa lại | Không chọn làm luồng chính |
| Tự biên soạn + AI tạo nháp theo lô + người duyệt | Mở rộng qua pack và quy trình biên tập | Có thể truy vết, tái lập, sửa | Chi phí chính là biên tập; runtime rẻ | Chọn |
| Nhập hàng loạt sách/video vào RAG | Dữ liệu lớn nhưng trùng và khó phân cấp | Quyền sử dụng và tính đúng chưa giải quyết | Tốn xử lý, truy hồi, context | Chưa triển khai |
| SQLite truy vấn học liệu đã duyệt | Đủ cho giai đoạn hiện tại | Dễ kiểm provenance và giới hạn | Không cần embedding service | Chọn trước |
| STT/TTS GPU đồng thời LLM | Dễ tranh VRAM trên 8 GB | Có thể offload/OOM | Tăng đuôi độ trễ | Chỉ thử sau benchmark |
| Audio bài học đã cache + speech CPU | Mở rộng theo gói bài | Nghe rà được, fallback rõ | Tốn dung lượng nhưng giảm chờ | Chọn trước |

Thứ tự thực hiện:

1. **P0 — Nền nội dung:** pin đề cương, quy tắc license, bổ sung content-pack/schema, sửa kiểm từ/sense, rà 14 bài hiện có.
2. **P0 — Một gói sau nhập môn:** dùng bài mẫu để chốt rubric, audio và quy trình duyệt; hoàn thiện ngày 15–28 trước khi nhân rộng.
3. **P1 — Hội thoại giọng nói:** benchmark hai ASR và TTS CPU, thêm push-to-talk và sửa transcript; giữ phản hồi phát âm ở mức tham khảo.
4. **P1 — Mở rộng đến ngày 90:** bài đọc/hội thoại tái sử dụng vốn từ, đánh giá tháng tách pool.
5. **P2 — Chấm phát âm:** chỉ triển khai điểm số sau khi có tập nhãn chuyên môn và kiểm độ tin cậy.

Chi phí phục vụ nên đo bằng số lượt LLM trên một buổi học, tổng thời gian GPU, tỷ lệ hit cache audio, độ trễ p50/p95 và số phút biên tập trên mỗi unit đạt chuẩn. Các ngưỡng hiệu năng phải được chọn sau đo trên máy thực tế; khảo sát này không hứa rằng một model mới sẽ nhanh hơn hoặc dạy tốt hơn model hiện tại.

## 11. Phạm vi chưa hoàn thành

Kiểm tra kỹ thuật trong phiên: `npm run content:validate` cho **0 lỗi, 14 cảnh báo** trên nội dung hiện tại (Pinyin và mức tái sử dụng từ). Kiểm tra JSON nghiên cứu, tham chiếu ID, độ phủ ngày 15–90, token câu mẫu, tách pool, liên kết file và checksum PDF cho **0 lỗi**. Có **3 cảnh báo khác Pinyin thư viện** trong bài mẫu (还是 và 谢谢); giữ để người có chuyên môn rà, không tự sửa theo thư viện. Kết quả trong [validation.json](research/2026-11-12/validation.json). Chưa chạy build hoặc benchmark AI vì không thay mã runtime/model.

Chưa đọc đầy đủ mọi sách trả phí; chưa xác minh trực tiếp Chinese Grammar Wiki do 403; tải PDF GF 0025-2021 không thành công trong phiên, dù đã đọc trang công bố; chưa chuẩn hóa toàn bộ PDF HSK; chưa nhập lộ trình mới vào app; chưa tạo/duyệt audio; chưa benchmark STT/TTS; chưa có người rà chuyên môn cho bài mẫu. Những mục này là công việc triển khai/biên tập tiếp theo, không được tính là đã hoàn thành chỉ vì đã có danh sách nguồn.

