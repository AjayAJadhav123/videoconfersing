import fetch from 'node-fetch';

/**
 * Send message to Gemini AI
 * Protected endpoint - requires JWT authentication
 */
export const sendMessage = async (req, res) => {
  try {
    const { message } = req.body;

    // Validate message
    if (!message || typeof message !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Message is required and must be a string'
      });
    }

    // Enforce message length limit
    if (message.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Message cannot be empty'
      });
    }

    if (message.length > 500) {
      return res.status(400).json({
        success: false,
        message: 'Message too long. Maximum 500 characters allowed.'
      });
    }

    // Check if Gemini API key is configured
    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
    
    if (!GEMINI_API_KEY) {
      console.error('GEMINI_API_KEY not configured in environment variables');
      return res.status(503).json({
        success: false,
        message: 'AI service is currently unavailable. Please try again later.'
      });
    }

    // Prepare request to Gemini API
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${GEMINI_API_KEY}`;
    
    const requestBody = {
      contents: [
        {
          parts: [
            {
              text: `You are Apna AI Assistant, a helpful chatbot for Apna Video Call application.

Context: Apna Video Call is a professional video conferencing platform with features like:
- HD video calls with multiple participants
- Screen sharing capabilities
- Real-time chat messaging
- Private meetings with password protection
- Meeting history tracking
- Secure authentication

User question: ${message.trim()}

Provide a helpful, concise, and friendly response. Keep responses under 150 words. If the question is about technical issues, provide clear troubleshooting steps.`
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

    // Call Gemini API
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
      timeout: 10000 // 10 second timeout
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Gemini API Error:', response.status, errorText);
      
      if (response.status === 429) {
        return res.status(429).json({
          success: false,
          message: 'Too many requests. Please try again in a moment.'
        });
      }
      
      if (response.status === 400) {
        return res.status(400).json({
          success: false,
          message: 'Invalid request. Please try rephrasing your question.'
        });
      }

      return res.status(503).json({
        success: false,
        message: 'AI service error. Please try again later.'
      });
    }

    const data = await response.json();
    
    // Extract AI response
    if (data.candidates && data.candidates[0]?.content?.parts[0]?.text) {
      const aiResponse = data.candidates[0].content.parts[0].text;
      
      return res.status(200).json({
        success: true,
        message: aiResponse,
        timestamp: new Date().toISOString()
      });
    } else {
      console.error('Invalid Gemini API response format:', JSON.stringify(data));
      return res.status(503).json({
        success: false,
        message: 'Received invalid response from AI service. Please try again.'
      });
    }

  } catch (error) {
    console.error('Chatbot controller error:', error.message);
    
    if (error.name === 'AbortError') {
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
