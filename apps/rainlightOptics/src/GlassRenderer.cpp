#include "GlassRenderer.h"

namespace {
    constexpr float startAngle = -2.76f;
    constexpr float endAngle = -0.38f;
    constexpr float innerRadius = 0.16f;
    constexpr float outerRadius = 0.87f;

    void allocateColor(ofFbo& buffer, glm::vec2 size, int format) {
        ofFbo::Settings settings;
        settings.width = static_cast<int>(size.x);
        settings.height = static_cast<int>(size.y);
        settings.internalformat = format;
        settings.textureTarget = GL_TEXTURE_2D;
        settings.useDepth = false;
        settings.useStencil = false;
        buffer.allocate(settings);
        buffer.getTexture().setTextureWrap(GL_CLAMP_TO_EDGE, GL_CLAMP_TO_EDGE);
    }
}

bool GlassRenderer::setup() {
    ofDisableArbTex();
    quad.setMode(OF_PRIMITIVE_TRIANGLE_STRIP);
    for (const glm::vec2 corner : {glm::vec2(0, 0), glm::vec2(1, 0),
                                  glm::vec2(0, 1), glm::vec2(1, 1)}) {
        quad.addVertex(glm::vec3(corner, 0));
        quad.addTexCoord(corner);
    }
    const bool sceneLoaded = sceneShader.load("shaders/quad.vert", "shaders/world.frag");
    const bool rainLoaded = rainShader.load("shaders/quad.vert", "shaders/rain.frag");
    const bool glassLoaded = glassShader.load("shaders/quad.vert", "shaders/glass.frag");
    return sceneLoaded && rainLoaded && glassLoaded;
}

void GlassRenderer::allocate(glm::vec2 size) {
    if (frameSize == size) {
        return;
    }
    frameSize = size;
    allocateColor(scene, size, GL_RGBA8);
    allocateColor(rain, size, GL_RGBA16F);
}

void GlassRenderer::drawQuad(const ofRectangle& bounds) const {
    ofPushMatrix();
    ofTranslate(bounds.x, bounds.y);
    ofScale(bounds.width, bounds.height, 1);
    quad.draw();
    ofPopMatrix();
}

void GlassRenderer::renderFrame(bool showSide, bool glassEnabled, bool depthWarp, float seconds) {
    sideView = showSide;
    allocate(sideView ? glm::vec2(1280, 720) : glm::vec2(1920, 800));
    heroDrop = {frameSize.x * 0.60f, frameSize.y * 0.35f, 7.0f, 8.5f};
    ofDisableAlphaBlending();
    scene.begin();
    sceneShader.begin();
    sceneShader.setUniform2f("uSize", frameSize.x, frameSize.y);
    sceneShader.setUniform1f("uTime", seconds);
    sceneShader.setUniform1i("uSide", sideView);
    sceneShader.setUniform1f("uDepthWarp", depthWarp ? 1.0f : 0.0f);
    sceneShader.setUniform1i("uIntoBuffer", 1);
    quad.draw();
    sceneShader.end();
    scene.end();
    if (glassEnabled) {
        renderRain();
    }
}

void GlassRenderer::setWiper(float elapsed) {
    wiperElapsed = elapsed;
}

void GlassRenderer::renderRain() {
    rain.begin();
    rainShader.begin();
    rainShader.setUniform2f("uSize", frameSize.x, frameSize.y);
    rainShader.setUniform1i("uSide", sideView);
    rainShader.setUniform4f("uDrop", heroDrop.x, heroDrop.y, heroDrop.z, heroDrop.w);
    rainShader.setUniform4f("uSweep", startAngle, endAngle, innerRadius, outerRadius);
    rainShader.setUniform3f("uWiper", wiperElapsed, sweepSeconds, wetnessRecoverySeconds);
    rainShader.setUniform1i("uIntoBuffer", 1);
    quad.draw();
    rainShader.end();
    rain.end();
}

void GlassRenderer::bindGlass(float gong, int mode) {
    glassShader.begin();
    glassShader.setUniformTexture("uScene", scene.getTexture(), 0);
    glassShader.setUniform2f("uSize", frameSize.x, frameSize.y);
    glassShader.setUniform4f("uDrop", heroDrop.x, heroDrop.y, heroDrop.z, heroDrop.w);
    glassShader.setUniform1i("uMode", mode);
    glassShader.setUniform1f("uGong", gong);
}

void GlassRenderer::draw(bool glassEnabled, float gong) {
    bindGlass(gong, glassEnabled ? 1 : 0);
    if (glassEnabled) {
        glassShader.setUniformTexture("uRain", rain.getTexture(), 1);
    }
    drawQuad({0, 0, frameSize.x, frameSize.y});
    glassShader.end();
}

void GlassRenderer::drawMagnified(const ofRectangle& bounds) {
    bindGlass(0, 2);
    glassShader.setUniformTexture("uRain", rain.getTexture(), 1);
    drawQuad(bounds);
    glassShader.end();
}

void GlassRenderer::drawSweepGuide() const {
    const glm::vec2 pivot = frameSize * glm::vec2(0.49f, 1.04f);
    ofPolyline outline;
    for (int i = 0; i <= 64; ++i) {
        const float angle = ofLerp(startAngle, endAngle, i / 64.0f);
        const glm::vec2 direction(std::cos(angle), std::sin(angle));
        outline.addVertex(glm::vec3(pivot + direction * (frameSize.y * outerRadius), 0));
    }
    ofSetColor(149, 224, 236, 135);
    outline.draw();
    ofSetColor(255);
}

void GlassRenderer::drawCabin() {
    const glm::vec2 pivot = frameSize * glm::vec2(0.49f, 1.04f);
    if (wiperElapsed >= 0 && wiperElapsed < 2 * sweepSeconds) {
        const float progress = 1.0f - std::abs(1.0f - wiperElapsed / sweepSeconds);
        const float angle = ofLerp(startAngle, endAngle, progress);
        const glm::vec2 direction(std::cos(angle), std::sin(angle));
        const auto mid = pivot + direction * (frameSize.y * innerRadius);
        const auto tip = pivot + direction * (frameSize.y * outerRadius);
        ofSetColor(12, 18, 24);
        ofSetLineWidth(3);
        ofDrawLine(pivot, mid);
        ofDrawLine(mid, tip);
        ofSetLineWidth(1);
    }

    const float width = frameSize.x;
    const float height = frameSize.y;
    ofPath sill;
    sill.setFillColor(ofColor(8, 13, 21));
    sill.moveTo(0, height * 0.84f);
    sill.bezierTo(width * 0.23f, height * 0.97f, width * 0.77f, height * 0.97f, width, height * 0.82f);
    sill.lineTo(width, height);
    sill.lineTo(0, height);
    sill.close();
    sill.draw();
    ofSetColor(217, 144, 63);
    for (int i = 0; i < 7; ++i) {
        ofDrawCircle(width * (0.10f + i * 0.023f), height * (0.92f + i * 0.003f), 2);
    }
    ofSetColor(255);
}
