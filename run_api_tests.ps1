#!/usr/bin/env pwsh

# API Test Runner for Apna Video Call - Phase 2
# This script systematically tests all backend endpoints

$BACKEND_URL = "http://localhost:8081/api"
$RESULTS = @()

function Log {
    param([string]$Message)
    Write-Host $Message
    $RESULTS += $Message
}

function Test-API {
    param(
        [string]$Name,
        [string]$Method,
        [string]$Endpoint,
        [hashtable]$Headers = @{},
        [string]$Body = "",
        [string]$TestDescription = ""
    )
    
    Log ""
    Log "Testing: $Name"
    Log "  Description: $TestDescription"
    Log "  Method: $Method $Endpoint"
    
    try {
        $params = @{
            Uri = "$BACKEND_URL$Endpoint"
            Method = $Method
            ContentType = "application/json"
            ErrorAction = "Stop"
        }
        
        if ($Headers.Count -gt 0) {
            $params.Headers = $Headers
        }
        
        if ($Body) {
            $params.Body = $Body
        }
        
        $response = Invoke-RestMethod @params
        
        if ($response.success -or $response.status -eq "OK") {
            Log "  RESULT: PASS"
            return $response
        } else {
            Log "  RESULT: FAIL - $($response.message)"
            return $null
        }
    } catch {
        Log "  RESULT: FAIL - $($_.Exception.Message)"
        return $null
    }
}

# ============================================================================
# TEST SUITE 1: Authentication & User Management
# ============================================================================

Log "`n=== TEST SUITE 1: AUTHENTICATION & USER MANAGEMENT ==="

# Generate unique test user
$testId = Get-Random
$testUser = @{
    username = "testuser_$testId"
    password = "TestPass123!"
    email = "test_$testId@example.com"
} | ConvertTo-Json

# Test 1.1: User Registration
$registerResponse = Test-API -Name "1.1 User Registration" `
    -Method "POST" `
    -Endpoint "/users/register" `
    -Body $testUser `
    -TestDescription "Create new user account"

if ($registerResponse) {
    $userId = $registerResponse.userId
    $username = ($testUser | ConvertFrom-Json).username
    Log "  Generated user ID: $userId"
}

# Test 1.2: User Login
$loginData = ($testUser | ConvertFrom-Json) | Select-Object username, password | ConvertTo-Json
$loginResponse = Test-API -Name "1.2 User Login" `
    -Method "POST" `
    -Endpoint "/users/login" `
    -Body $loginData `
    -TestDescription "Login with valid credentials"

$token = $null
if ($loginResponse) {
    $token = $loginResponse.token
    Log "  Generated token (length): $($token.Length) chars"
}

# Test 1.3: Duplicate Registration (should fail with 409)
Test-API -Name "1.3 Duplicate Registration" `
    -Method "POST" `
    -Endpoint "/users/register" `
    -Body $testUser `
    -TestDescription "Try to register same username - should get error"

# ============================================================================
# TEST SUITE 2: Meeting Management
# ============================================================================

Log "`n=== TEST SUITE 2: MEETING MANAGEMENT ==="

if ($token) {
    $headers = @{"Authorization" = "Bearer $token"}
    
    # Test 2.1: Create Meeting
    $meetingData = @{
        meetingTitle = "Test Meeting $(Get-Random)"
        isPrivate = $false
    } | ConvertTo-Json
    
    $meetingResponse = Test-API -Name "2.1 Create Meeting" `
        -Method "POST" `
        -Endpoint "/meetings/create" `
        -Headers $headers `
        -Body $meetingData `
        -TestDescription "Create a new public meeting"
    
    if ($meetingResponse) {
        $meetingCode = $meetingResponse.meetingCode
        Log "  Generated meeting code: $meetingCode"
    }
    
    # Test 2.2: Get Meeting Info
    if ($meetingCode) {
        Test-API -Name "2.2 Get Meeting Info" `
            -Method "GET" `
            -Endpoint "/meetings/info?meetingCode=$meetingCode" `
            -Headers $headers `
            -TestDescription "Retrieve meeting details"
    }
    
    # Test 2.3: Get User Activity (Meeting History)
    Test-API -Name "2.5 Meeting History" `
        -Method "GET" `
        -Endpoint "/users/get_all_activity" `
        -Headers $headers `
        -TestDescription "Retrieve user's past meetings"
}

# ============================================================================
# TEST SUITE 7: Transcription (without Socket.IO)
# ============================================================================

Log "`n=== TEST SUITE 7: TRANSCRIPTION ==="

if ($token -and $meetingCode) {
    $headers = @{"Authorization" = "Bearer $token"}
    
    # Test 7.1: Start Transcription
    $transcriptStartData = @{
        meetingCode = $meetingCode
        language = "en-US"
    } | ConvertTo-Json
    
    $transcriptResponse = Test-API -Name "7.1 Start Transcription" `
        -Method "POST" `
        -Endpoint "/transcription/start" `
        -Headers $headers `
        -Body $transcriptStartData `
        -TestDescription "Start transcription in meeting"
    
    if ($transcriptResponse) {
        $transcriptId = $transcriptResponse.transcript.id
        Log "  Generated transcript ID: $transcriptId"
    }
    
    # Test 7.2: Add Transcript Segment
    $segmentData = @{
        meetingCode = $meetingCode
        speaker = $username
        speakerId = "test-socket-123"
        text = "This is a test transcript segment for validation"
        confidence = 0.95
    } | ConvertTo-Json
    
    Test-API -Name "7.2 Add Transcript Segment" `
        -Method "POST" `
        -Endpoint "/transcription/segment" `
        -Headers $headers `
        -Body $segmentData `
        -TestDescription "Add speech-to-text segment"
    
    # Test 7.4: Stop Transcription
    $stopData = @{
        meetingCode = $meetingCode
    } | ConvertTo-Json
    
    Test-API -Name "7.4 Stop Transcription" `
        -Method "POST" `
        -Endpoint "/transcription/stop" `
        -Headers $headers `
        -Body $stopData `
        -TestDescription "Stop active transcription"
    
    # Test 7.5: Get Transcript
    Test-API -Name "7.5 Get Transcript" `
        -Method "GET" `
        -Endpoint "/transcription/$meetingCode" `
        -Headers $headers `
        -TestDescription "Retrieve completed transcript"
    
    # Test 7.6: Search Transcript
    $searchData = @{
        meetingCode = $meetingCode
        query = "test"
    } | ConvertTo-Json
    
    Test-API -Name "7.6 Search Transcript" `
        -Method "POST" `
        -Endpoint "/transcription/search" `
        -Headers $headers `
        -Body $searchData `
        -TestDescription "Search for text in transcript"
}

# ============================================================================
# TEST SUITE 8: AI Chatbot
# ============================================================================

Log "`n=== TEST SUITE 8: AI CHATBOT ==="

if ($token) {
    $headers = @{"Authorization" = "Bearer $token"}
    
    # Test 8.1: Chatbot Message
    $chatbotData = @{
        message = "What is the purpose of this video conference application?"
    } | ConvertTo-Json
    
    $chatbotResponse = Test-API -Name "8.1 Chatbot Message" `
        -Method "POST" `
        -Endpoint "/chatbot/message" `
        -Headers $headers `
        -Body $chatbotData `
        -TestDescription "Send message to Gemini chatbot"
    
    if ($chatbotResponse -and $chatbotResponse.reply) {
        Log "  Chatbot response length: $($chatbotResponse.reply.Length) chars"
        Log "  Response preview: $($chatbotResponse.reply.Substring(0, [Math]::Min(100, $chatbotResponse.reply.Length)))..."
    }
}

# ============================================================================
# SUMMARY
# ============================================================================

Log "`n=== TEST EXECUTION COMPLETE ===="
Log "Tests executed: $($RESULTS.Count / 3)" # Rough estimate
Log "Review results above for PASS/FAIL status"
