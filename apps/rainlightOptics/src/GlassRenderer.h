#pragma once

#include "ofMain.h"

class GlassRenderer {
public:
    bool setup();
    void renderFrame(bool sideView, bool glassEnabled, bool depthWarp, float seconds);
    void draw(bool glassEnabled, float gong);
    void drawCabin();
    void drawSweepGuide() const;
    void drawMagnified(const ofRectangle& bounds);
    void setWiper(float elapsed);
    static constexpr float sweepSeconds = 0.82f;
    static constexpr float wetnessRecoverySeconds = 4.2f;
    static constexpr float wiperCycle = 2 * sweepSeconds + wetnessRecoverySeconds;
    glm::vec2 size() const { return frameSize; }
    glm::vec2 featuredDrop() const { return {heroDrop.x, heroDrop.y}; }

private:
    void allocate(glm::vec2 size);
    void renderRain();
    void drawQuad(const ofRectangle& bounds) const;
    void bindGlass(float gong, int mode);

    ofFbo scene;
    ofFbo rain;
    ofShader sceneShader;
    ofShader rainShader;
    ofShader glassShader;
    ofMesh quad;
    glm::vec2 frameSize{0, 0};
    glm::vec4 heroDrop{0, 0, 0, 0};
    bool sideView = false;
    float wiperElapsed = -1.0f;
};
