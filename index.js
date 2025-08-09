/* *
 * This sample demonstrates handling intents from an Alexa skill using the Alexa Skills Kit SDK (v2).
 * Please visit https://alexa.design/cookbook for additional examples on implementing slots, dialog management,
 * session persistence, api calls, and more.
 * */
const Alexa = require('ask-sdk-core');
const https = require('https');

// 時刻を取得
const now = new Date();
const japanTime = new Date(now.toLocaleString("en-US", {timeZone: "Asia/Tokyo"}));
const currentTime = japanTime.toLocaleString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short'
});
const timeInfo = {
    date: japanTime.toLocaleDateString('ja-JP'),
    time: japanTime.toLocaleTimeString('ja-JP', {hour12: false}),
    dayOfWeek: japanTime.toLocaleDateString('ja-JP', {weekday: 'long'}),
    hour: japanTime.getHours()
};


const LaunchRequestHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'LaunchRequest';
    },
    handle(handlerInput) {
        const speakOutput = '何が知りたいか教えてね？';

        // セッション開始時に会話履歴を初期化
        const sessionAttributes = handlerInput.attributesManager.getSessionAttributes();
        sessionAttributes.conversationHistory = [];
        handlerInput.attributesManager.setSessionAttributes(sessionAttributes);

        return handlerInput.responseBuilder
            .speak(speakOutput)
            .reprompt(speakOutput)
            .getResponse();
    }
};

const GetQueryIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && Alexa.getIntentName(handlerInput.requestEnvelope) === 'GetQueryIntent';
    },
    handle(handlerInput) {
        return new Promise((resolve, reject) => {
            try {
                // ユーザーの発話を取得
                const userQuery = handlerInput.requestEnvelope.request.intent.slots.query.value;
                
                // セッション属性から会話履歴を取得
                const sessionAttributes = handlerInput.attributesManager.getSessionAttributes();
                let conversationHistory = sessionAttributes.conversationHistory || [];
                
                // OpenAI APIキー（環境変数から取得することを推奨）
                // const openaiApiKey = process.env.OPENAI_API_KEY;
                const openaiApiKey = "sk-proj-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
             
                if (!openaiApiKey) {
                    throw new Error('OpenAI API key is not configured');
                }
                
                // 最初の発話かどうかを判定
                const isFirstMessage = conversationHistory.length === 0;
                
                // 会話履歴にユーザーの新しい発話を追加
                let userContent = `回答は150文字程度で生成してください。${userQuery}`;
                
                // 最初の発話の場合のみ現在地と時刻情報を追加
                if (isFirstMessage) {
                    userContent += `必要な場合に限って以下の内容を参考に回答してください。現在地は京成線のxx駅で現在時刻は${timeInfo.date}（${timeInfo.dayOfWeek}）の${timeInfo.time}です。他の人に現在地を知られたくないため、現在地は読み上げないようにしてください、xx駅という名称が必要な場合は最寄り駅のように秘匿するようにお願いします。`;
                }
                
                conversationHistory.push({
                    role: "user",
                    content: userContent
                });
                
                // リクエストデータ
                const postData = JSON.stringify({
                    model: "gpt-4.1-nano",
                    messages: conversationHistory,
                    max_tokens: 100,
                    temperature: 0.7
                });
                
                // リクエストオプション
                const options = {
                    hostname: 'api.openai.com',
                    port: 443,
                    path: '/v1/chat/completions',
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${openaiApiKey}`,
                        'Content-Length': Buffer.byteLength(postData)
                    }
                };
                
                // HTTPSリクエストを送信
                const req = https.request(options, (res) => {
                    let data = '';
                    
                    res.on('data', (chunk) => {
                        data += chunk;
                    });
                    
                    res.on('end', () => {
                        try {
                            const response = JSON.parse(data);
                            const speakOutput = (response.choices && 
                                               response.choices[0] && 
                                               response.choices[0].message && 
                                               response.choices[0].message.content) || 
                                               'すみません、回答を取得できませんでした。';

                            // AIの回答を会話履歴に追加
                            conversationHistory.push({
                                role: "assistant",
                                content: speakOutput
                            });
                            
                            // 会話履歴が長くなりすぎないよう制限（最新の10往復まで保持）
                            if (conversationHistory.length > 20) {
                                conversationHistory = conversationHistory.slice(-20);
                            }
                            
                            // セッション属性に会話履歴を保存
                            sessionAttributes.conversationHistory = conversationHistory;
                            handlerInput.attributesManager.setSessionAttributes(sessionAttributes);

                            // 続きの会話を促すメッセージを追加
                            const continuePrompt = '他に何か聞きたいことはある？';

                            resolve(handlerInput.responseBuilder
                                .speak(speakOutput + ' ' + continuePrompt)
                                .reprompt('何か他に質問はありますか？')
                                .getResponse());
                        } catch (parseError) {
                            console.error('JSON parse error:', parseError);
                            resolve(handlerInput.responseBuilder
                                .speak('すみません、レスポンスの処理でエラーが発生しました。他に何か聞きたいことはある？')
                                .reprompt('何か他に質問はありますか？')
                                .getResponse());
                        }
                    });
                });
                
                req.on('error', (error) => {
                    console.error('Request error:', error);
                    resolve(handlerInput.responseBuilder
                        .speak('すみません、リクエストでエラーが発生しました。もう一度お試しください。')
                        .reprompt('何か他に質問はありますか？')
                        .getResponse());
                });
                
                // リクエストデータを送信
                req.write(postData);
                req.end();
                
            } catch (error) {
                console.error('Handler error:', error);
                resolve(handlerInput.responseBuilder
                    .speak('すみません、エラーが発生しました。もう一度お試しください。')
                    .reprompt('何か他に質問はありますか？')
                    .getResponse());
            }
        });
    }
};


const HelpIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.HelpIntent';
    },
    handle(handlerInput) {
        const speakOutput = 'なになにについて教えて？のように質問してくれるかな？続けて質問することもできるよ！';

        return handlerInput.responseBuilder
            .speak(speakOutput)
            .reprompt(speakOutput)
            .getResponse();
    }
};

const CancelAndStopIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && (Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.CancelIntent'
                || Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.StopIntent');
    },
    handle(handlerInput) {
        const speakOutput = 'また遊んでね！';

        // セッション終了時に会話履歴をクリア
        const sessionAttributes = handlerInput.attributesManager.getSessionAttributes();
        sessionAttributes.conversationHistory = [];
        handlerInput.attributesManager.setSessionAttributes(sessionAttributes);

        return handlerInput.responseBuilder
            .speak(speakOutput)
            .getResponse();
    }
};

/* *
 * FallbackIntent triggers when a customer says something that doesn't map to any intents in your skill
 * It must also be defined in the language model (if the locale supports it)
 * This handler can be safely added but will be ingnored in locales that do not support it yet 
 * */
const FallbackIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.FallbackIntent';
    },
    handle(handlerInput) {
        const speakOutput = '聞き取れなかったよ。もう一度質問してくれるかな？';

        return handlerInput.responseBuilder
            .speak(speakOutput)
            .reprompt(speakOutput)
            .getResponse();
    }
};

/* *
 * SessionEndedRequest notifies that a session was ended. This handler will be triggered when a currently open 
 * session is closed for one of the following reasons: 1) The user says "exit" or "quit". 2) The user does not 
 * respond or says something that does not match an intent defined in your voice model. 3) An error occurs 
 * */
const SessionEndedRequestHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'SessionEndedRequest';
    },
    handle(handlerInput) {
        console.log(`~~~~ Session ended: ${JSON.stringify(handlerInput.requestEnvelope)}`);
        // Any cleanup logic goes here.
        return handlerInput.responseBuilder.getResponse(); // notice we send an empty response
    }
};

/* *
 * The intent reflector is used for interaction model testing and debugging.
 * It will simply repeat the intent the user said. You can create custom handlers for your intents 
 * by defining them above, then also adding them to the request handler chain below 
 * */
const IntentReflectorHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest';
    },
    handle(handlerInput) {
        const intentName = Alexa.getIntentName(handlerInput.requestEnvelope);
        const speakOutput = `You just triggered ${intentName}`;

        return handlerInput.responseBuilder
            .speak(speakOutput)
            //.reprompt('add a reprompt if you want to keep the session open for the user to respond')
            .getResponse();
    }
};

/**
 * Generic error handling to capture any syntax or routing errors. If you receive an error
 * stating the request handler chain is not found, you have not implemented a handler for
 * the intent being invoked or included it in the skill builder below 
 * */
const ErrorHandler = {
    canHandle() {
        return true;
    },
    handle(handlerInput, error) {
        const speakOutput = 'Sorry, I had trouble doing what you asked. Please try again.';
        console.log(`~~~~ Error handled: ${JSON.stringify(error)}`);

        return handlerInput.responseBuilder
            .speak(speakOutput)
            .reprompt(speakOutput)
            .getResponse();
    }
};

/**
 * This handler acts as the entry point for your skill, routing all request and response
 * payloads to the handlers above. Make sure any new handlers or interceptors you've
 * defined are included below. The order matters - they're processed top to bottom 
 * */
exports.handler = Alexa.SkillBuilders.custom()
    .addRequestHandlers(
        LaunchRequestHandler,
        GetQueryIntentHandler,
        HelpIntentHandler,
        CancelAndStopIntentHandler,
        FallbackIntentHandler,
        SessionEndedRequestHandler,
        IntentReflectorHandler)
    .addErrorHandlers(
        ErrorHandler)
    .withCustomUserAgent('sample/hello-world/v1.2')
    .lambda();
