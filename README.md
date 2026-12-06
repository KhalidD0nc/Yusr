# يُسر (Yusr)

يُسر وكيل صوتي لخدمة زوار الحج والعمرة داخل تطبيق مشغّل الاتصالات. يتيح الديمو الاختيار من ثلاث باقات eSIM تجريبية، وإعادة إرسال رمز QR بعد التحقق من الطلب، والتثبيت اليدوي للشريحة، وترقية باقة الخط بعد تأكيد المستخدم.

نموذج أولي لمسار 02 (تيسير خدمة العملاء) في Telethon 2026. يستلهم الفريق تصميم الواجهة من Virgin Mobile KSA، الشريك البلاتيني، ويستخدم باقات Telotim ومحاكاة لخدمات المشغّل.

## المستندات

1. [نظرة عامة والمعمارية](docs/01-overview.md)
2. [أدوات الـ Mock API](docs/02-mock-tools.md)
3. [سيناريو الديمو](docs/03-demo-flow.md)
4. [خطة البناء](docs/04-build-plan.md)
5. [اللغات](docs/05-languages.md)

[مرجع الفكرة السابق](https://claude.ai/artifact/WmfUKDnapLmPaS9r4NLZ2D)

## Website UI

The Soob website and Yusr voice widget are kept separately in [`ui/`](ui/). The agent tools and voice-session integration remain under `src/`.

To run the UI locally:

```bash
cd ui
python3 -m http.server 3000
```
