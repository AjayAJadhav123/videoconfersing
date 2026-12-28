import fetch from 'node-fetch';

/**
 * Send message to Gemini AI
 * Protected endpoint - requires JWT authentication
 */
export const sendMessage = async (req, res) => {
  try {
    const { message } = req.body;

    console.log('📝 Chatbot request received:', {
      hasMessage: !!message,
      messageType: typeof message,
      messageLength: message?.length || 0
    });

    // Validate message
    if (!message || typeof message !== 'string') {
      console.error('❌ Invalid message format:', { type: typeof message, value: message });
      return res.status(400).json({
        success: false,
        message: 'Message is required and must be a string'
      });
    }

    // Enforce message length limit
    if (message.trim().length === 0) {
      console.error('❌ Empty message received');
      return res.status(400).json({
        success: false,
        message: 'Message cannot be empty'
      });
    }

    if (message.length > 500) {
      console.error('❌ Message too long:', message.length);
      return res.status(400).json({
        success: false,
        message: 'Message too long. Maximum 500 characters allowed.'
      });
    }

    // Check if Gemini API key is configured
    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
    
    if (!GEMINI_API_KEY) {
      console.error('❌ GEMINI_API_KEY not configured in environment variables');
      return res.status(503).json({
        success: false,
        message: 'AI service is currently unavailable. Please check server configuration.'
      });
    }

    console.log('✓ API key configured, preparing Gemini request...');

    // Prepare request to Gemini API - Use gemini-3.5-flash-lite (verified HTTP 200 in v1 API; gemini-3.8-flash currently returns 503/timeout)
    const GEMINI_API_VERSION = 'v1';
    const GEMINI_MODEL = 'gemini-3.5-flash-lite';
    const apiUrl = `https://generativelanguage.googleapis.com/${GEMINI_API_VERSION}/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;
    
    const cleanMessage = message.trim();
    
    const requestBody = {
      contents: [
        {
          parts: [
            {
              text: `You are Apna AI Assistant, a specialized chatbot ONLY for Apna Video Call application. IMPORTANT: Answer ONLY questions related to Apna Video Call features, usage, and troubleshooting.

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
- Maintain conversation context for follow-up questions

USER QUESTION: ${cleanMessage}

Remember: Answer ONLY if the question is related to Apna Video Call features. Otherwise, politely redirect using the rejection template.`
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

    console.log('📤 Sending request to Gemini API:', {
      url: apiUrl.split('?')[0] + '?key=[REDACTED]',
      messagePreview: cleanMessage.substring(0, 50) + '...'
    });

    // Call Gemini API with timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000); // 15 second timeout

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

    console.log('📥 Gemini API response status:', response.status);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Gemini API Error Response:', {
        status: response.status,
        statusText: response.statusText,
        body: errorText.substring(0, 200)
      });
      
      // Handle specific Gemini API errors
      if (response.status === 429) {
        console.error('⚠️ Gemini API quota/rate limit error (429)');
        return res.status(429).json({
          success: false,
          message: 'Too many requests to AI service. Please try again in a moment.'
        });
      }

      if (response.status === 401) {
        console.error('⚠️ Gemini API key/authentication error (401) - check API key validity');
        return res.status(503).json({
          success: false,
          message: 'AI service authentication failed. Please contact support.'
        });
      }

      if (response.status === 403) {
        console.error('⚠️ Gemini API permission error (403) - check API key permissions');
        return res.status(503).json({
          success: false,
          message: 'AI service permission denied. Please contact support.'
        });
      }

      if (response.status === 404) {
        console.error(`⚠️ Gemini API model error (404) - model ${GEMINI_MODEL} not found on ${GEMINI_API_VERSION}`);
        return res.status(503).json({
          success: false,
          message: 'AI model configuration error. Please contact support.'
        });
      }
      
      if (response.status === 400) {
        // Try to parse Gemini's error message for more details
        try {
          const errorData = JSON.parse(errorText);
          console.error('Gemini 400 Error details:', errorData);
          const errMsg = errorData.error?.message || '';

          if (errMsg.toLowerCase().includes('api key')) {
            console.error('⚠️ Gemini API key error (400)');
            return res.status(503).json({
              success: false,
              message: 'AI service authentication failed. Please contact support.'
            });
          }

          if (errMsg.toLowerCase().includes('model')) {
            console.error('⚠️ Gemini API model error (400)');
            return res.status(503).json({
              success: false,
              message: 'AI model configuration error. Please contact support.'
            });
          }
          
          // Check if it's a safety/filtering issue
          if (errMsg.includes('safety') || errMsg.includes('blocked')) {
            return res.status(400).json({
              success: false,
              message: 'Your message was blocked by safety filters. Please rephrase and try again.'
            });
          }
        } catch (e) {
          // Could not parse, continue with generic message
        }
        
        return res.status(400).json({
          success: false,
          message: 'Invalid request to AI service. Please try rephrasing your question.'
        });
      }

      // Service unavailable or other error
      return res.status(503).json({
        success: false,
        message: 'AI service temporarily unavailable. Please try again later.'
      });
    }

    const data = await response.json();
    
    console.log('✓ Gemini response received, checking format...');
    
    // Extract AI response - handle various Gemini response formats
    let aiResponse = null;
    
    if (data.candidates && data.candidates.length > 0) {
      const candidate = data.candidates[0];
      
      // Check for blocked/unsafe content
      if (candidate.finishReason === 'SAFETY') {
        console.warn('⚠️ Gemini response blocked by safety filters');
        return res.status(400).json({
          success: false,
          message: 'The response was blocked by safety filters. Please try a different question.'
        });
      }
      
      // Extract text from content
      if (candidate.content && candidate.content.parts && candidate.content.parts.length > 0) {
        aiResponse = candidate.content.parts[0].text;
      }
    }
    
    if (!aiResponse) {
      console.error('❌ No valid response text extracted from Gemini:', JSON.stringify(data).substring(0, 300));
      return res.status(503).json({
        success: false,
        message: 'Received unexpected response format from AI service. Please try again.'
      });
    }
    
    console.log('✓ AI Response generated successfully:', {
      length: aiResponse.length,
      preview: aiResponse.substring(0, 50) + '...'
    });
    
    return res.status(200).json({
      success: true,
      message: aiResponse,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    const sanitize = (str) => typeof str === 'string' ? str.replace(/key=[^&\s]+/gi, 'key=[REDACTED]') : str;
    console.error('❌ Chatbot controller error:', {
      name: error.name,
      message: sanitize(error.message),
      stack: sanitize(error.stack?.substring(0, 200))
    });
    
    if (error.name === 'AbortError' || error.message === 'The operation was aborted') {
      console.warn('⚠️ Gemini API request timeout');
      return res.status(504).json({
        success: false,
        message: 'AI service timeout. Please try again.'
      });
    }

    return res.status(500).json({
      success: false,
      message: 'An error occurred while processing your request. Please try again.'
    });
  }
};
