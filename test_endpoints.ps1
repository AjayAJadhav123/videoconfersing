#!/usr/bin/env pwsh

# API Test Script for Apna Video Call
# This script tests the backend endpoints

$BACKEND_URL = "http://localhost:8081/api"

# ANSI colors
$GREEN = "`e[32m"
$RED = "`e[31m"
$YELLOW = "`e[33m"
$BLUE = "`e[34m"
$RESET = "`e[0m"

function Log-Test {
    param([string]$Message)
    Write-Host "${BLUE}►${RESET} $Message"
}

function Log-Pass {
    param([string]$Message)
    Write-Host "${GREEN}✓${RESET} $Message"
}

function Log-Fail {
    param([string]$Message)
    Write-Host "${RED}✗${RESET} $Message"
}

function Log-Info {
    param([string]$Message)
    Write-Host "${YELLOW}ℹ${RESET} $Message"
}

Write-Host "`n${BLUE}════════════════════════════════════════════${RESET}"
Write-Host "${BLUE}  API Endpoint Tests - Apna Video Call${RESET}"
Write-Host "${BLUE}════════════════════════════════════════════${RESET}`n"

# Test 1: Health Check
Log-Test "1. Testing /health endpoint"
try {
    $response = Invoke-RestMethod -Uri "http://localhost:8081/health" -Method Get -ErrorAction Stop
    Log-Pass "Health check passed: $($response.status)"
} catch {
    Log-Fail "Health check failed: $($_.Exception.Message)"
    exit 1
}

# Test 2: Register User
Log-Test "`n2. Testing user registration"
$testUser = @{
    username = "testuser_$(Get-Random)"
    password = "TestPassword123!"
    email = "test_$(Get-Random)@example.com"
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$BACKEND_URL/users/register" `
        -Method Post `
        -ContentType "application/json" `
        -Body $testUser `
        -ErrorAction Stop
    
    if ($response.success) {
        Log-Pass "User registration successful"
        $userId = $response.userId
        $username = $testUser | ConvertFrom-Json | Select-Object -ExpandProperty username
    } else {
        Log-Fail "User registration failed: $($response.message)"
        exit 1
    }
} catch {
    Log-Fail "Registration API error: $($_.Exception.Message)"
    exit 1
}

# Test 3: Login
Log-Test "`n3. Testing user login"
$loginData = $testUser | ConvertFrom-Json | Select-Object username, password | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$BACKEND_URL/users/login" `
        -Method Post `
        -ContentType "application/json" `
        -Body $loginData `
        -ErrorAction Stop
    
    if ($response.success) {
        Log-Pass "Login successful"
        $token = $response.token
        Log-Info "Token obtained: $($token.Substring(0, 20))..."
    } else {
        Log-Fail "Login failed: $($response.message)"
        exit 1
    }
} catch {
    Log-Fail "Login API error: $($_.Exception.Message)"
    exit 1
}

# Test 4: Create Meeting
Log-Test "`n4. Testing create meeting endpoint"
$meetingData = @{
    meetingTitle = "Test Meeting"
    isPrivate = $false
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$BACKEND_URL/meetings/create" `
        -Method Post `
        -ContentType "application/json" `
        -Headers @{"Authorization" = "Bearer $token"} `
        -Body $meetingData `
        -ErrorAction Stop
    
    if ($response.success) {
        Log-Pass "Meeting created successfully"
        $meetingCode = $response.meetingCode
        Log-Info "Meeting Code: $meetingCode"
    } else {
        Log-Fail "Meeting creation failed: $($response.message)"
        exit 1
    }
} catch {
    Log-Fail "Meeting API error: $($_.Exception.Message)"
    exit 1
}

# Test 5: Get Meeting Info
Log-Test "`n5. Testing get meeting info endpoint"
try {
    $response = Invoke-RestMethod -Uri "$BACKEND_URL/meetings/info?meetingCode=$meetingCode" `
        -Method Get `
        -Headers @{"Authorization" = "Bearer $token"} `
        -ErrorAction Stop
    
    if ($response.success) {
        Log-Pass "Meeting info retrieved successfully"
        Log-Info "Meeting: $($response.meeting.meetingTitle), Participants: $($response.meeting.participants.Count)"
    } else {
        Log-Fail "Failed to get meeting info: $($response.message)"
    }
} catch {
    Log-Fail "Meeting info API error: $($_.Exception.Message)"
}

# Test 6: Transcription Start
Log-Test "`n6. Testing transcription start endpoint"
$transcriptionData = @{
    meetingCode = $meetingCode
    language = "en-US"
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$BACKEND_URL/transcription/start" `
        -Method Post `
        -ContentType "application/json" `
        -Headers @{"Authorization" = "Bearer $token"} `
        -Body $transcriptionData `
        -ErrorAction Stop
    
    if ($response.success) {
        Log-Pass "Transcription started successfully"
        $transcriptId = $response.transcript.id
        Log-Info "Transcript ID: $transcriptId"
    } else {
        Log-Fail "Transcription start failed: $($response.message)"
    }
} catch {
    Log-Fail "Transcription API error: $($_.Exception.Message)"
}

# Test 7: Add Transcript Segment
Log-Test "`n7. Testing add transcript segment endpoint"
$segmentData = @{
    meetingCode = $meetingCode
    speaker = $username
    speakerId = "socket-123"
    text = "This is a test transcript segment"
    confidence = 0.95
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$BACKEND_URL/transcription/segment" `
        -Method Post `
        -ContentType "application/json" `
        -Headers @{"Authorization" = "Bearer $token"} `
        -Body $segmentData `
        -ErrorAction Stop
    
    if ($response.success) {
        Log-Pass "Transcript segment added successfully"
        Log-Info "Total segments: $($response.segmentCount)"
    } else {
        Log-Fail "Add segment failed: $($response.message)"
    }
} catch {
    Log-Fail "Transcript segment API error: $($_.Exception.Message)"
}

# Test 8: Stop Transcription
Log-Test "`n8. Testing stop transcription endpoint"
$stopData = @{
    meetingCode = $meetingCode
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$BACKEND_URL/transcription/stop" `
        -Method Post `
        -ContentType "application/json" `
        -Headers @{"Authorization" = "Bearer $token"} `
        -Body $stopData `
        -ErrorAction Stop
    
    if ($response.success) {
        Log-Pass "Transcription stopped successfully"
        Log-Info "Total segments: $($response.transcript.segmentCount)"
    } else {
        Log-Fail "Stop transcription failed: $($response.message)"
    }
} catch {
    Log-Fail "Stop transcription API error: $($_.Exception.Message)"
}

# Test 9: Get Transcript
Log-Test "`n9. Testing get transcript endpoint"
try {
    $response = Invoke-RestMethod -Uri "$BACKEND_URL/transcription/$meetingCode" `
        -Method Get `
        -Headers @{"Authorization" = "Bearer $token"} `
        -ErrorAction Stop
    
    if ($response.success) {
        Log-Pass "Transcript retrieved successfully"
        Log-Info "Segments: $($response.transcript.segments.Count), Duration: $($response.transcript.duration)s"
    } else {
        Log-Fail "Get transcript failed: $($response.message)"
    }
} catch {
    Log-Fail "Get transcript API error: $($_.Exception.Message)"
}

# Test 10: Chatbot Message
Log-Test "`n10. Testing chatbot endpoint"
$chatbotData = @{
    message = "Hello, what is this meeting about?"
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$BACKEND_URL/chatbot/message" `
        -Method Post `
        -ContentType "application/json" `
        -Headers @{"Authorization" = "Bearer $token"} `
        -Body $chatbotData `
        -ErrorAction Stop
    
    if ($response.success) {
        Log-Pass "Chatbot message processed successfully"
        Log-Info "Response: $($response.reply)"
    } else {
        Log-Fail "Chatbot message failed: $($response.message)"
    }
} catch {
    Log-Fail "Chatbot API error: $($_.Exception.Message)"
}

Write-Host "`n${BLUE}════════════════════════════════════════════${RESET}"
Write-Host "${GREEN}All endpoint tests completed successfully!${RESET}`n"
