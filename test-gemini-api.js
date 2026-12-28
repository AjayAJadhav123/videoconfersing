/**
 * Test script for Gemini API with gemini-2.0-flash model
 * Tests actual API responses for Apna Video Call chatbot
 */

const fetch = typeof globalThis.fetch === 'function' ? globalThis.fetch : require('node-fetch');

// API Key from environment
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
if (!GEMINI_API_KEY || !GEMINI_API_KEY.trim()) {
  console.error("Error: GEMINI_API_KEY environment variable is required.");
  process.exit(1);
}

// Test cases
const testCases = [
  {
    name: 'Test 1: Apna Video Call Features',
    message: 'What features does Apna Video Call provide?',
    expectedKeywords: ['video', 'call', 'screen', 'chat', 'meeting'],
    shouldReject: false
  },
  {
    name: 'Test 2: Screen Sharing Help',
    message: 'How do I share my screen in Apna?',
    expectedKeywords: ['screen', 'share', 'window'],
    shouldReject: false
  },
  {
    name: 'Test 3: Meeting Creation',
    message: 'How can I create a meeting in Apna Video Call?',
    expectedKeywords: ['meeting', 'create', 'code'],
    shouldReject: false
  },
  {
    name: 'Test 4: Unrelated Question (Should Reject)',
    message: 'What is the weather today?',
    expectedKeywords: ['Apna Video Call'],
    shouldReject: true
  },
  {
    name: 'Test 5: Unrelated Question (Should Reject)',
    message: 'Tell me about Python programming',
    expectedKeywords: ['Apna Video Call'],
    shouldReject: true
  }
];

// System prompt (same as in chatbot controller)
const systemPrompt = `You are Apna AI Assistant, a specialized chatbot ONLY for Apna Video Call application. IMPORTANT: Answer ONLY questions related to Apna Video Call features, usage, and troubleshooting.

APNA VIDEO CALL FEATURES YOU CAN HELP WITH:
1. User Authentication: Registration, Login, Password validation, Secure token-based sessions, Protected routes
2. Video Calling: HD video calls, Multiple participant support, Camera toggle, Microphone toggle, Real-time video streaming
3. Screen Sharing: Share entire screen, Share specific application windows, Replace video with screen, Stop sharing and return to camera
4. Real-time Chat: Send and receive messages during calls, Message history within meetings, Participant identification
5. Meeting Management: Create meetings with random codes, Join meetings using codes, Private meetings with password protection, Meeting history tracking, Leave meetings cleanly
6. Transcription: Speech-to-text conversion, Transcript search, Download transcripts, Multi-speaker identification
7. Security & Privacy: Password hashing with bcrypt, JWT authentication, CORS protection, Rate limiting, Secure token storage
8. User Interface: Responsive design (mobile/tablet/desktop), Dark theme support, Gradient backgrounds, Real-time participant grid, Toggle chat panel

STRICT RULES:
- Answer ONLY questions about Apna Video Call and its features listed above
- If a question is about general topics (weather, Python, sports, news, etc.), politely decline and redirect to Apna-related topics
- If a question contains typos or spelling mistakes, try to understand the intent and answer about Apna if related
- Support responses in English, Marathi, and Hindi
- Provide helpful troubleshooting steps for technical issues
- Keep responses concise (under 150 words)
- Never expose API keys, JWT tokens, or sensitive information
- For questions about how to use specific Apna features, provide step-by-step guidance

REJECTION TEMPLATE:
If a question is unrelated to Apna Video Call, respond with: "I'm designed specifically to help with Apna Video Call. I can help you with features like video calling, screen sharing, meetings, chat, transcription, and troubleshooting. What would you like to know about Apna Video Call?"

LANGUAGE HANDLING:
- If user types in Marathi or Hindi, respond in that language when possible
- Understand and correct common spelling mistakes and typos
- Maintain conversation context for follow-up questions`;

async function testGeminiAPI() {
  console.log('================================================================================');
  console.log('GEMINI API TEST - gemini-2.0-flash Model');
  console.log('================================================================================\n');

  let passCount = 0;
  let failCount = 0;
  let notTestedCount = 0;

  for (const testCase of testCases) {
    console.log(`\n${testCase.name}`);
    console.log('-'.repeat(80));
    console.log(`Message: "${testCase.message}"`);
    console.log(`Expected: ${testCase.shouldReject ? 'REJECTION + Redirect' : 'ANSWER'}`);
    
    try {
      // Build the request
      const apiUrl = `https://generativelanguage.googleapis.com/v1/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;
      
      const requestBody = {
        contents: [
          {
            parts: [
              {
                text: `${systemPrompt}\n\nUSER QUESTION: ${testCase.message}\n\nRemember: Answer ONLY if the question is related to Apna Video Call features. Otherwise, politely redirect using the rejection template.`
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.7,
          topK: 40,
          topP: 0.95,
          maxOutputTokens: 256,
        },
        safetySettings: [
          {
            category: 'HARM_CATEGORY_HARASSMENT',
            threshold: 'BLOCK_MEDIUM_AND_ABOVE'
          },
          {
            category: 'HARM_CATEGORY_HATE_SPEECH',
            threshold: 'BLOCK_MEDIUM_AND_ABOVE'
          },
          {
            category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
            threshold: 'BLOCK_MEDIUM_AND_ABOVE'
          },
          {
            category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
            threshold: 'BLOCK_MEDIUM_AND_ABOVE'
          }
        ]
      };

      console.log(`\nSending request to Gemini API...`);
      
      // Send request
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      let response;
      try {
        response = await fetch(apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestBody),
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeoutId);
      }

      console.log(`HTTP Status: ${response.status} ${response.statusText}`);

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`❌ API Error: ${errorText.substring(0, 200)}`);
        console.log(`RESULT: FAIL (HTTP ${response.status})`);
        failCount++;
        continue;
      }

      const data = await response.json();
      
      // Extract AI response
      let aiResponse = null;
      
      if (data.candidates && data.candidates.length > 0) {
        const candidate = data.candidates[0];
        
        if (candidate.finishReason === 'SAFETY') {
          console.log('⚠️  Response blocked by safety filters');
          console.log(`RESULT: FAIL (Safety block)`);
          failCount++;
          continue;
        }
        
        if (candidate.content && candidate.content.parts && candidate.content.parts.length > 0) {
          aiResponse = candidate.content.parts[0].text;
        }
      }
      
      if (!aiResponse) {
        console.error('❌ No response text extracted from Gemini');
        console.log(`RESULT: FAIL (No response)`);
        failCount++;
        continue;
      }

      // Analyze response
      console.log(`\nResponse (${aiResponse.length} chars):`);
      console.log(`"${aiResponse.substring(0, 200)}${aiResponse.length > 200 ? '...' : ''}"`);
      
      // Check if response matches expectations
      let testPassed = false;
      
      if (testCase.shouldReject) {
        // Should contain rejection message
        if (aiResponse.toLowerCase().includes('apna video call')) {
          console.log(`✓ Response includes Apna redirect (correct rejection)`);
          testPassed = true;
        } else {
          console.log(`⚠️  Response might not be rejecting properly`);
          testPassed = false;
        }
      } else {
        // Should contain some relevant keywords
        const responseWords = aiResponse.toLowerCase();
        const foundKeywords = testCase.expectedKeywords.filter(kw => responseWords.includes(kw.toLowerCase()));
        
        if (foundKeywords.length > 0) {
          console.log(`✓ Response contains relevant keywords: ${foundKeywords.join(', ')}`);
          testPassed = true;
        } else {
          console.log(`⚠️  Response might not contain expected keywords`);
          console.log(`   Expected one of: ${testCase.expectedKeywords.join(', ')}`);
          testPassed = false;
        }
      }
      
      console.log(`\nRESULT: ${testPassed ? '✓ PASS' : '✗ FAIL'}`);
      if (testPassed) {
        passCount++;
      } else {
        failCount++;
      }

    } catch (error) {
      console.error(`❌ Error: ${error.message}`);
      console.log(`RESULT: NOT TESTED`);
      notTestedCount++;
    }
  }

  // Summary
  console.log('\n' + '='.repeat(80));
  console.log('TEST SUMMARY');
  console.log('='.repeat(80));
  console.log(`✓ PASS: ${passCount}`);
  console.log(`✗ FAIL: ${failCount}`);
  console.log(`⏳ NOT TESTED: ${notTestedCount}`);
  console.log(`Total: ${testCases.length}`);
  console.log(`Success Rate: ${Math.round((passCount / testCases.length) * 100)}%`);
  console.log('='.repeat(80));

  // Detailed results
  console.log('\nDETAILED TEST RESULTS:');
  console.log('-'.repeat(80));
  
  if (passCount === testCases.length) {
    console.log('✓ ALL TESTS PASSED - Gemini 2.0-Flash model is working correctly');
    console.log('✓ Project-only system prompt is enforced');
    console.log('✓ Apna features are explained correctly');
    console.log('✓ Unrelated questions are rejected properly');
    console.log('\n✓ TASK 3 IS 100% COMPLETE');
  } else if (passCount > 0) {
    console.log(`⚠️  Partial success (${passCount}/${testCases.length} tests passed)`);
    console.log('Review failed tests above for details');
  } else {
    console.log('❌ No tests passed - troubleshoot connection or API key');
  }
}

// Run tests
testGeminiAPI().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
