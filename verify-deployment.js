#!/usr/bin/env node

/**
 * Deployment Verification Script
 * Tests production deployment endpoints and configuration
 * 
 * Usage: node verify-deployment.js <backend-url> <frontend-url>
 * Example: node verify-deployment.js https://api.example.com https://app.example.com
 */

const https = require('https');
const http = require('http');

const args = process.argv.slice(2);
const backendUrl = args[0];
const frontendUrl = args[1];

if (!backendUrl || !frontendUrl) {
    console.error('❌ Usage: node verify-deployment.js <backend-url> <frontend-url>');
    console.error('❌ Example: node verify-deployment.js https://api.example.com https://app.example.com');
    process.exit(1);
}

console.log('================================================================================');
console.log('DEPLOYMENT VERIFICATION SCRIPT');
console.log('================================================================================');
console.log(`Backend URL: ${backendUrl}`);
console.log(`Frontend URL: ${frontendUrl}`);
console.log('================================================================================\n');

let passCount = 0;
let failCount = 0;

function makeRequest(url) {
    return new Promise((resolve, reject) => {
        const lib = url.startsWith('https') ? https : http;
        
        lib.get(url, (res) => {
            let data = '';
            
            res.on('data', (chunk) => {
                data += chunk;
            });
            
            res.on('end', () => {
                resolve({
                    statusCode: res.statusCode,
                    headers: res.headers,
                    body: data
                });
            });
        }).on('error', (err) => {
            reject(err);
        });
    });
}

async function testHealthCheck() {
    console.log('TEST 1: Backend Health Check');
    console.log('-------------------');
    
    try {
        const response = await makeRequest(`${backendUrl}/health`);
        
        if (response.statusCode === 200) {
            const data = JSON.parse(response.body);
            if (data.status === 'OK') {
                console.log('✅ PASS: Health check returned 200 OK');
                console.log(`   Status: ${data.status}`);
                console.log(`   Message: ${data.message}`);
                passCount++;
            } else {
                console.log('❌ FAIL: Health check returned unexpected data');
                console.log(`   Data: ${response.body}`);
                failCount++;
            }
        } else {
            console.log(`❌ FAIL: Health check returned ${response.statusCode}`);
            failCount++;
        }
    } catch (error) {
        console.log(`❌ FAIL: ${error.message}`);
        failCount++;
    }
    console.log('');
}

async function testCORS() {
    console.log('TEST 2: CORS Configuration');
    console.log('-------------------');
    
    try {
        const response = await makeRequest(`${backendUrl}/health`);
        const corsHeader = response.headers['access-control-allow-origin'];
        
        if (corsHeader) {
            console.log(`✅ PASS: CORS header present`);
            console.log(`   Value: ${corsHeader}`);
            
            if (corsHeader === frontendUrl || corsHeader === '*') {
                console.log(`✅ PASS: CORS allows frontend URL`);
                passCount += 2;
            } else {
                console.log(`⚠️  WARNING: CORS may not allow frontend URL`);
                console.log(`   Expected: ${frontendUrl}`);
                console.log(`   Got: ${corsHeader}`);
                passCount++;
                failCount++;
            }
        } else {
            console.log('❌ FAIL: No CORS header found');
            console.log('   This may cause frontend-backend connectivity issues');
            failCount++;
        }
    } catch (error) {
        console.log(`❌ FAIL: ${error.message}`);
        failCount++;
    }
    console.log('');
}

async function testHTTPS() {
    console.log('TEST 3: HTTPS Configuration');
    console.log('-------------------');
    
    if (backendUrl.startsWith('https://')) {
        console.log('✅ PASS: Backend uses HTTPS');
        passCount++;
    } else {
        console.log('❌ FAIL: Backend does not use HTTPS');
        console.log('   Production deployments should use HTTPS');
        failCount++;
    }
    
    if (frontendUrl.startsWith('https://')) {
        console.log('✅ PASS: Frontend uses HTTPS');
        passCount++;
    } else {
        console.log('❌ FAIL: Frontend does not use HTTPS');
        console.log('   Production deployments should use HTTPS');
        failCount++;
    }
    console.log('');
}

async function testFrontend() {
    console.log('TEST 4: Frontend Accessibility');
    console.log('-------------------');
    
    try {
        const response = await makeRequest(frontendUrl);
        
        if (response.statusCode === 200) {
            console.log('✅ PASS: Frontend is accessible');
            console.log(`   Status: ${response.statusCode}`);
            
            if (response.body.includes('<!DOCTYPE html>') || response.body.includes('<html')) {
                console.log('✅ PASS: Frontend returns HTML');
                passCount += 2;
            } else {
                console.log('⚠️  WARNING: Frontend may not be properly configured');
                passCount++;
                failCount++;
            }
        } else {
            console.log(`❌ FAIL: Frontend returned ${response.statusCode}`);
            failCount++;
        }
    } catch (error) {
        console.log(`❌ FAIL: ${error.message}`);
        failCount++;
    }
    console.log('');
}

async function testAPIEndpoint() {
    console.log('TEST 5: API Endpoints');
    console.log('-------------------');
    
    try {
        // Test a protected endpoint (should return 401 or 400, not 404)
        const response = await makeRequest(`${backendUrl}/api/users/get_all_activity`);
        
        if (response.statusCode === 401) {
            console.log('✅ PASS: Protected API endpoint exists and requires authentication');
            passCount++;
        } else if (response.statusCode === 404) {
            console.log('❌ FAIL: API endpoint not found');
            console.log('   This may indicate routing issues');
            failCount++;
        } else {
            console.log(`⚠️  WARNING: API endpoint returned unexpected status ${response.statusCode}`);
            console.log('   Expected: 401 (Unauthorized)');
            passCount++;
        }
    } catch (error) {
        console.log(`❌ FAIL: ${error.message}`);
        failCount++;
    }
    console.log('');
}

async function runTests() {
    console.log('Starting verification tests...\n');
    
    await testHealthCheck();
    await testCORS();
    await testHTTPS();
    await testFrontend();
    await testAPIEndpoint();
    
    console.log('================================================================================');
    console.log('VERIFICATION RESULTS');
    console.log('================================================================================');
    console.log(`Total Tests: ${passCount + failCount}`);
    console.log(`✅ Passed: ${passCount}`);
    console.log(`❌ Failed: ${failCount}`);
    console.log('================================================================================\n');
    
    if (failCount === 0) {
        console.log('🎉 ALL TESTS PASSED! Deployment looks good.');
        console.log('\nNext steps:');
        console.log('1. Test user registration and login');
        console.log('2. Test meeting creation and joining');
        console.log('3. Test video call between 2 devices');
        console.log('4. Monitor logs for 24 hours');
        process.exit(0);
    } else {
        console.log('⚠️  SOME TESTS FAILED. Please review the errors above.');
        console.log('\nCommon issues:');
        console.log('- CORS not configured correctly');
        console.log('- Environment variables not set');
        console.log('- Backend not fully deployed');
        console.log('- Database connection issues');
        process.exit(1);
    }
}

runTests();
