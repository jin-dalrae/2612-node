#pragma once

#include "OpticsHud.h"

class ofApp : public ofBaseApp {
public:
    void setup() override;
    void update() override;
    void draw() override;
    void keyPressed(int key) override;

private:
    GlassRenderer renderer;
    OpticsHud optics;
    double time = 0;
    double gongTime = -60;
    double wiperTime = -60;
    unsigned long long lastUpdate = 0;
    bool ready = false;
    bool sideView = false;
    bool glassEnabled = true;
    bool depthWarp = true;
    bool showHud = true;
    bool paused = false;
    bool fullscreen = false;
};
