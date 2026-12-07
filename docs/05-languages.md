# اللغات

يُسر يرد بلغة المستخدم. هذي اللغات الخمس اللي نجهّزها ونجرّبها للديمو:

| اللغة | الرمز | صوت ← نص (Scribe) | نص ← صوت (ElevenLabs) | ملاحظة |
|---|---|---|---|---|
| الإندونيسية | `id` | مدعومة | مدعومة | لغة القصة الرئيسية في العرض |
| العربية | `ar` | مدعومة | مدعومة | الواجهة لازم تدعم الاتجاه من اليمين (RTL) |
| الإنجليزية | `en` | مدعومة | مدعومة | لغة احتياطية لأي زائر |
| التركية | `tr` | مدعومة | مدعومة | |
| الصينية (الماندرين) | `zh` | مدعومة | مدعومة | جرّبها بدري، أكثر لغة ممكن تحتاج اختيار صوت مناسب |

مصدر الدعم: [لغات ElevenLabs](https://help.elevenlabs.io/hc/en-us/articles/13313366263441-What-languages-do-you-support) و[صفحة النماذج](https://elevenlabs.io/docs/overview/models).

## كيف تشتغل اللغة

1. Scribe يكتشف لغة الكلام ويرجّع رمزها.
2. الرمز يروح مع الرسالة للوكيل، والوكيل يرد بنفس اللغة.
3. الرد يتحوّل صوت بنفس اللغة، ويرجع `lang` في الرد عشان الواجهة.
4. تبدأ المحادثة بالاكتشاف التلقائي. تظهر اللغة المكتشفة في رأس المحادثة، ومن نفس المكان يقدر المستخدم يثبّت لغة يدويًا أو يرجع للاكتشاف التلقائي.

## جمل التجربة

كل لغة فيها جملتين: إعادة إرسال الرمز، وترقية الباقة. لازم كل جملة تطلع البطاقة الصحيحة والرد بنفس اللغة.

| اللغة | إعادة إرسال الرمز | ترقية الباقة |
|---|---|---|
| الإندونيسية | Kode QR SIM saya hilang, bisa dikirim ulang? | Saya butuh kuota lebih, tolong upgrade paket saya. |
| العربية | ضاع مني رمز الشريحة، ممكن ترسله مرة ثانية؟ | أبي بيانات أكثر، رقّ باقتي. |
| الإنجليزية | I lost my eSIM QR code, can you send it again? | I need more data, please upgrade my plan. |
| التركية | eSIM QR kodumu kaybettim, tekrar gönderebilir misiniz? | Daha fazla internete ihtiyacım var, paketimi yükseltir misiniz? |
| الصينية | 我的eSIM二维码丢了，可以再发一次吗？ | 我需要更多流量，请帮我升级套餐。 |

## في العرض الحي

القصة الأساسية بالإندونيسية. بعدها مشهد قصير (حوالي 20 ثانية) يقول فيه المقدّم نفس الطلب بالصينية أو التركية، عشان يبان إن نفس الوكيل يخدم كل الزوار.

## الأصوات

صوت لكل لغة من مكتبة ElevenLabs، كلها بنفس الشخصية: صوت نسائي هادي ودافي، متحدثة أصلية للغة. المعرّفات الأساسية في `src/lib/voice/tts.ts`.

| اللغة | الأساسي | المعرّف | البديل | المعرّف |
|---|---|---|---|---|
| الإندونيسية | Nesah Paramitha – Warm, Calm and Clear | `fUesUKVrbYRcEnWoLXet` | Velora – Warm, Youthful & Conversational | `TrU3igk19A4aIUi2GAA2` |
| العربية (سعودي) | Heba Mansuri – Arabic Customer Care | `QsV9PCczMIklRM6xLPAS` | Hana – Casual & Relatable (حجازي) | `kdUY91gH5xyDHapxlthT` |
| الإنجليزية | Lauren – Friendly, Comforting and Soft | `DODLEQrClDo8wCz460ld` | Jessica – Playful, Bright, Warm | `r1KmysJdVYZjJCm4mL3b` |
| التركية | Gozde Arikan – Soft, Warm and Clear | `aEJD8mYP0nuof1XHShVY` | Filiz – Breathy, Soft and Airy | `PHNT5rJxxIZ4i7JkGLjC` |
| الصينية | Julia – Young, Smooth and Neutral | `tOuLUAIdXShmWH7PEUrU` | Yating Lin – Relaxed & Spontaneous (بكين) | `5eoK8NqMBsMdqUmImHNs` |

- تجنّب الأصوات اللي عليها Live Moderation (مثل Ahu التركية): تزيد التأخير وما تشتغل مع ElevenAgents.
- أضف الأصوات إلى My Voices في حساب ElevenLabs قبل استخدامها من الـ API.
