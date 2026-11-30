ОБНОВЛЕНИЕ PAINT STUDIO BOT — АКАДЕМИЯ И ГОЛОСА

1. Открой в Telegram кнопку «Академия обучения» или страницу /academy.
2. Курсы должны лежать в academy/courses/:
   - audio_academy.html
   - kodlab.html
   - profi_quest.html
   - python_audio_course.html

3. Для естественной серверной озвучки создай ресурс Azure AI Speech и добавь в Render:
   AZURE_SPEECH_KEY = ключ ресурса
   AZURE_SPEECH_REGION = регион ресурса (например, westeurope)

4. Поддерживаемые голоса:
   Русский: ru-RU-SvetlanaNeural (женский), ru-RU-DmitryNeural (мужской)
   Украинский: uk-UA-PolinaNeural (женский), uk-UA-OstapNeural (мужской)

5. Без Azure-ключа академия пытается использовать установленные голоса Android/браузера через SpeechSynthesis. Их качество и наличие зависят от устройства.

6. Новые переменные добавлены в render.yaml как sync:false. Секретный ключ нельзя размещать в HTML, GitHub или открытом репозитории.

Проверка: GET /academy, GET /academy/courses/<имя>, POST /api/tts.
