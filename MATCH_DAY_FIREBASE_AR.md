# Match Day — Firebase

تطبيق StreamBox لا يتصل بـ Sportmonks مباشرة.

المسار الذي يقرأه:
`match_day/{YYYY-MM-DD}/matches/{fixtureId}`

خدمة الـbackend هي التي تجلب Sportmonks وتكتب البيانات إلى Firebase. التطبيق يقرأ Firebase ويطابق `broadcasters` مع القنوات الموجودة في الكتالوج، ثم OK يفتح القناة المطابقة في Player.

لذلك لا تضع `SPORTMONKS_API_TOKEN` أو أي secret داخل تطبيق StreamBox.
