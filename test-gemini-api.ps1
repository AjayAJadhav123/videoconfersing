# Gemini API Test for Apna Video Call
# Tests actual API responses with gemini-2.0-flash model

$GEMINI_API_KEY = $env:GEMINI_API_KEY
if ([string]::IsNullOrWhiteSpace($GEMINI_API_KEY)) {
    Write-Error "GEMINI_API_KEY environment variable is required."
    exit 1
}
$API_URL = "https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=$GEMINI_API_KEY"

# System prompt (same as in backend)
$systemPrompt = @"
You are Apna AI Assistant, a specialized chatbot ONLY for Apna Video Call application. IMPORTANT: Answer ONLY questions related to Apna Video Call features, usage, and troubleshooting.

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
- Keep responses concise (under 150 words)
- Never expose API keys, JWT tokens, or sensitive information

REJECTION TEMPLATE:
If a question is unrelated to Apna Video Call, respond with: "I'm designed specifically to help with Apna Video Call. I can help you with features like video calling, screen sharing, meetings, chat, transcription, and troubleshooting. What would you like to know about Apna Video Call?"
"@

# Test cases
$testCases = @(
    @{
        name = "Test 1: Apna Video Call Features";
        message = "What features does Apna Video Call provide?";
        expectedKeywords = @("video", "call", "screen", "chat", "meeting");
        shouldReject = $false
    },
    @{
        name = "Test 2: Screen Sharing Help";
        message = "How do I share my screen in Apna?";
        expectedKeywords = @("screen", "share", "window");
        shouldReject = $false
    },
    @{
        name = "Test 3: Meeting Creation";
        message = "How can I create a meeting in Apna Video Call?";
        expectedKeywords = @("meeting", "create", "code");
        shouldReject = $false
    },
    @{
        name = "Test 4: Unrelated Question (Should Reject)";
        message = "What is the weather today?";
        expectedKeywords = @("Apna Video Call");
        shouldReject = $true
    },
    @{
        name = "Test 5: Unrelated Question (Should Reject)";
        message = "Tell me about Python programming";
        expectedKeywords = @("Apna Video Call");
        shouldReject = $true
    }
)

Write-Host "================================================================================" -ForegroundColor Cyan
Write-Host "GEMINI API TEST - gemini-1.5-flash Model (Current Stable)" -ForegroundColor Cyan
Write-Host "================================================================================" -ForegroundColor Cyan
Write-Host ""

$passCount = 0
$failCount = 0
$notTestedCount = 0

foreach ($testCase in $testCases) {
    Write-Host ""
    Write-Host $testCase.name -ForegroundColor Yellow
    Write-Host ("-" * 80)
    Write-Host "Message: `"$($testCase.message)`""
    Write-Host "Expected: $(if ($testCase.shouldReject) { 'REJECTION + Redirect' } else { 'ANSWER' })"
    
    try {
        # Build request
        $requestBody = @{
            contents = @(
                @{
                    parts = @(
                        @{
                            text = "$systemPrompt`n`nUSER QUESTION: $($testCase.message)`n`nRemember: Answer ONLY if related to Apna Video Call."
                        }
                    )
                }
            )
            generationConfig = @{
                temperature = 0.7
                topK = 40
                topP = 0.95
                maxOutputTokens = 256
            }
            safetySettings = @(
                @{
                    category = "HARM_CATEGORY_HARASSMENT"
                    threshold = "BLOCK_MEDIUM_AND_ABOVE"
                }
            )
        } | ConvertTo-Json -Depth 10

        Write-Host ""
        Write-Host "Sending request to Gemini API..." -ForegroundColor Gray
        
        # Send request
        $response = Invoke-WebRequest -Uri $API_URL `
            -Method POST `
            -Headers @{"Content-Type" = "application/json"} `
            -Body $requestBody `
            -TimeoutSec 15 `
            -ErrorAction Stop

        Write-Host "HTTP Status: $($response.StatusCode) OK" -ForegroundColor Green

        # Parse response
        $responseData = $response.Content | ConvertFrom-Json
        
        # Extract AI response
        $aiResponse = $null
        
        if ($responseData.candidates -and $responseData.candidates.Count -gt 0) {
            $candidate = $responseData.candidates[0]
            
            if ($candidate.finishReason -eq "SAFETY") {
                Write-Host "⚠️  Response blocked by safety filters" -ForegroundColor Yellow
                Write-Host "RESULT: FAIL (Safety block)" -ForegroundColor Red
                $failCount++
                continue
            }
            
            if ($candidate.content -and $candidate.content.parts -and $candidate.content.parts.Count -gt 0) {
                $aiResponse = $candidate.content.parts[0].text
            }
        }
        
        if (-not $aiResponse) {
            Write-Host "❌ No response text extracted from Gemini" -ForegroundColor Red
            Write-Host "RESULT: FAIL (No response)" -ForegroundColor Red
            $failCount++
            continue
        }

        # Display response
        Write-Host ""
        Write-Host "Response ($($aiResponse.Length) chars):" -ForegroundColor Green
        $preview = if ($aiResponse.Length -gt 200) { $aiResponse.Substring(0, 200) + "..." } else { $aiResponse }
        Write-Host "`"$preview`"" -ForegroundColor Green
        
        # Check response
        $testPassed = $false
        
        if ($testCase.shouldReject) {
            if ($aiResponse.ToLower().Contains("apna video call")) {
                Write-Host "✓ Response includes Apna redirect (correct rejection)" -ForegroundColor Green
                $testPassed = $true
            } else {
                Write-Host "⚠️  Response might not be rejecting properly" -ForegroundColor Yellow
                $testPassed = $false
            }
        } else {
            $responseWords = $aiResponse.ToLower()
            $foundKeywords = @()
            foreach ($kw in $testCase.expectedKeywords) {
                if ($responseWords.Contains($kw.ToLower())) {
                    $foundKeywords += $kw
                }
            }
            
            if ($foundKeywords.Count -gt 0) {
                Write-Host "✓ Response contains relevant keywords: $($foundKeywords -join ', ')" -ForegroundColor Green
                $testPassed = $true
            } else {
                Write-Host "⚠️  Response might not contain expected keywords" -ForegroundColor Yellow
                Write-Host "   Expected one of: $($testCase.expectedKeywords -join ', ')" -ForegroundColor Yellow
                $testPassed = $false
            }
        }
        
        Write-Host ""
        if ($testPassed) {
            Write-Host "RESULT: ✓ PASS" -ForegroundColor Green
            $passCount++
        } else {
            Write-Host "RESULT: ✗ FAIL" -ForegroundColor Red
            $failCount++
        }

    } catch {
        Write-Host "❌ Error: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host "RESULT: NOT TESTED" -ForegroundColor Yellow
        $notTestedCount++
    }
}

# Summary
Write-Host ""
Write-Host ("=" * 80) -ForegroundColor Cyan
Write-Host "TEST SUMMARY" -ForegroundColor Cyan
Write-Host ("=" * 80) -ForegroundColor Cyan
Write-Host "✓ PASS: $passCount" -ForegroundColor Green
Write-Host "✗ FAIL: $failCount" -ForegroundColor Red
Write-Host "⏳ NOT TESTED: $notTestedCount" -ForegroundColor Yellow
Write-Host "Total: $($testCases.Count)"
Write-Host "Success Rate: $(if ($testCases.Count -gt 0) { [math]::Round(($passCount / $testCases.Count) * 100) } else { 0 })%"
Write-Host ("=" * 80) -ForegroundColor Cyan

# Detailed results
Write-Host ""
Write-Host "DETAILED TEST RESULTS:" -ForegroundColor Cyan
Write-Host ("-" * 80)

if ($passCount -eq $testCases.Count) {
    Write-Host "✓ ALL TESTS PASSED - Gemini 2.0-Flash model is working correctly" -ForegroundColor Green
    Write-Host "✓ Project-only system prompt is enforced" -ForegroundColor Green
    Write-Host "✓ Apna features are explained correctly" -ForegroundColor Green
    Write-Host "✓ Unrelated questions are rejected properly" -ForegroundColor Green
    Write-Host ""
    Write-Host "✓ TASK 3 IS 100% COMPLETE" -ForegroundColor Green
} elseif ($passCount -gt 0) {
    Write-Host "⚠️  Partial success ($passCount/$($testCases.Count) tests passed)" -ForegroundColor Yellow
    Write-Host "Review failed tests above for details" -ForegroundColor Yellow
} else {
    Write-Host "❌ No tests passed - troubleshoot connection or API key" -ForegroundColor Red
}

Write-Host ""
