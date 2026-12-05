#include "ofApp.h"
#include <algorithm>

void ofApp::setup() {
    ofSetWindowTitle("Rainlight Express | Optics Study");
    ofSetVerticalSync(true);
    lastUpdate = ofGetElapsedTimeMicros();
    ready = renderer.setup();
}

void ofApp::update() {
    const auto now = ofGetElapsedTimeMicros();
    if (!paused) {
        time += static_cast<double>(now - lastUpdate) / 1e6;
    }
    lastUpdate = now;
}

void ofApp::draw() {
    ofClear(5, 11, 18);
    if (!ready) {
        ofSetColor(255);
        ofDrawBitmapString("Rainlight shader load failed. Check the console and bin/data/shaders.", 24, 36);
        return;
    }

    const float sinceGong = static_cast<float>(time - gongTime);
    const float gong = glm::smoothstep(0.0f, 0.25f, sinceGong)
                     * (1.0f - glm::smoothstep(0.25f, 1.60f, sinceGong));
    const float sinceWiper = static_cast<float>(time - wiperTime);
    renderer.setWiper(sinceWiper);
    renderer.renderFrame(sideView, glassEnabled, depthWarp, static_cast<float>(time));
    const auto frame = renderer.size();
    const float reserved = fullscreen ? 0.0f : 44.0f;
    const float windowWidth = static_cast<float>(ofGetWidth());
    const float availableHeight = std::max(1.0f, ofGetHeight() - reserved);
    const float scale = std::min(windowWidth / frame.x, availableHeight / frame.y);
    const auto offset = glm::vec2((windowWidth - scale * frame.x) / 2,
                                 reserved + (availableHeight - scale * frame.y) / 2);
    ofPushMatrix();
    ofTranslate(offset.x, offset.y);
    ofScale(scale, scale, 1.0f);
    renderer.draw(glassEnabled, gong);
    if (sideView) {
        renderer.drawCabin();
        if (showHud && glassEnabled) {
            optics.draw(renderer, sinceWiper < GlassRenderer::wiperCycle);
        }
    }
    ofPopMatrix();

    if (!fullscreen) {
        ofSetColor(208, 222, 229);
        ofDrawBitmapString(sideView ? "SIDE WINDOW STUDY" : "CEILING PREVIEW", 20, 17);
        ofDrawBitmapString(glassEnabled ? "GLASS" : "BASELINE", 188, 17);
        ofDrawBitmapString(ofToString(ofGetFrameRate(), 1) + " fps" + (paused ? "  /  PAUSED" : ""), 281, 17);
        ofDrawBitmapString(depthWarp ? "FAR SCALE ON" : "FAR SCALE OFF", 455, 17);
        ofSetColor(145, 169, 186);
        ofDrawBitmapString("1 Ceiling   2 Side   B Glass   G Gong   W Wiper   H HUD   P Depth   Space Pause   F Fullscreen",
                           20, 36);
    }
}

void ofApp::keyPressed(int key) {
    switch (key) {
        case '1': sideView = false; break;
        case '2': sideView = true; break;
        case 'b': glassEnabled = !glassEnabled; break;
        case 'p': depthWarp = !depthWarp; break;
        case 'g': gongTime = time; break;
        case 'w':
            if (sideView && time - wiperTime >= GlassRenderer::wiperCycle) {
                wiperTime = time;
            }
            break;
        case 'h': showHud = !showHud; break;
        case '[': optics.adjustIncidence(-0.04); break;
        case ']': optics.adjustIncidence(0.04); break;
        case ' ': paused = !paused; break;
        case 'f':
            fullscreen = !fullscreen;
            ofSetFullscreen(fullscreen);
            break;
    }
}
