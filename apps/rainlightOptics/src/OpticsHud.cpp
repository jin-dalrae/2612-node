#include "OpticsHud.h"
#include "DropOptics.h"
#include <array>
#include <cmath>

namespace {
    constexpr std::array<double, 7> wavelengths{650, 610, 580, 540, 500, 460, 420};
    const std::array<ofColor, 7> spectrum{
        ofColor(255, 111, 102), ofColor(255, 162, 87), ofColor(248, 219, 111),
        ofColor(135, 237, 166), ofColor(102, 223, 235), ofColor(113, 166, 255),
        ofColor(193, 144, 255)
    };
    const ofColor text(211, 230, 240);
    const ofColor muted(153, 188, 205);
    const ofColor accent(249, 215, 159);

    void panel(const ofRectangle& bounds) {
        ofFill();
        ofSetColor(7, 19, 32, 231);
        ofDrawRectangle(bounds);
        ofNoFill();
        ofSetColor(68, 115, 133, 205);
        ofDrawRectangle(bounds);
        ofFill();
    }
}

void OpticsHud::adjustIncidence(double difference) {
    impact = std::clamp(impact + difference, 0.17, 0.91);
}

void OpticsHud::draw(GlassRenderer& renderer, bool sweepActive) const {
    ofEnableAlphaBlending();
    if (sweepActive) {
        renderer.drawSweepGuide();
    }
    drawDiagram();

    const glm::vec2 point = renderer.featuredDrop();
    const ofRectangle preview(934, 91, 280, 280);
    ofSetColor(140, 219, 228, 185);
    ofNoFill();
    ofDrawCircle(point, 15);
    ofFill();
    const glm::vec2 leader = point + glm::vec2(16, 0);
    ofDrawLine(leader, glm::vec2(preview.x, leader.y));

    panel({preview.x - 13, preview.y - 37, preview.width + 26, preview.height + 81});
    renderer.drawMagnified(preview);
    ofSetColor(text);
    ofDrawBitmapString("DROPLET  /  INVERTED PROJECTION", preview.x, preview.y - 14);
    ofSetColor(muted);
    ofDrawBitmapString("Live scene through a lens proxy", preview.x, preview.getBottom() + 23);
    if (sweepActive) {
        ofSetColor(text);
        ofDrawBitmapString("WATER SWEEP", 686, 575);
        ofSetColor(muted);
        ofDrawBitmapString("Cleared arc and residual water", 686, 597);
    }
    ofSetColor(255);
    ofDisableAlphaBlending();
}

void OpticsHud::drawDiagram() const {
    panel({46, 54, 516, 504});
    const glm::dvec2 center(274, 286);
    constexpr double radius = 76.0;
    const auto onScreen = [&](glm::dvec2 p) {
        return glm::vec2(center + radius * glm::dvec2(p.x, -p.y));
    };
    const auto line = [&](glm::dvec2 a, glm::dvec2 b) {
        ofDrawLine(onScreen(a), onScreen(b));
    };

    ofSetColor(text);
    ofDrawBitmapString("OPTICS OF A RAINDROP", 66, 82);
    ofSetColor(muted);
    ofDrawBitmapString("Prismatic refraction and internal reflection", 66, 105);
    ofSetColor(40, 108, 131, 75);
    ofDrawCircle(onScreen({0, 0}), radius);
    ofNoFill();
    ofSetColor(96, 171, 194);
    ofDrawCircle(onScreen({0, 0}), radius);
    ofFill();
    ofSetColor(96, 151, 166, 110);
    line({-2.5, 0}, {3.2, 0});

    const auto green = DropOptics::trace(540, impact);
    const double focus = DropOptics::focusDistance(green);
    ofSetColor(221, 237, 235, 182);
    line({-2.5, impact}, green.entry);
    line(green.entry * 1.36, green.entry * 0.73);
    const glm::dvec2 incoming(-1, 0);
    const double incidence = glm::radians(green.incidenceDegrees);
    ofPolyline angleArc;
    for (int i = 0; i <= 16; ++i) {
        const double angle = incidence * i / 16.0;
        const auto p = onScreen(green.entry + 0.25 * glm::dvec2(incoming.x * std::cos(angle), std::sin(angle)));
        angleArc.addVertex(glm::vec3(p, 0));
    }
    angleArc.draw();

    for (std::size_t i = 0; i < wavelengths.size(); ++i) {
        const auto ray = DropOptics::trace(wavelengths[i], impact);
        ofSetColor(ofColor(spectrum[i], 116));
        line(ray.entry, ray.back);
        line(ray.back, ray.bounceExit);
        line(ray.bounceExit, ray.bounceExit + ray.reflected * 1.43);
        ofSetColor(spectrum[i]);
        line(ray.back, ray.back + ray.transmitted * 1.68);
        ofDrawRectangle(66 + i * 51, 468, 39, 3);
        ofDrawBitmapString(ofToString(static_cast<int>(wavelengths[i])), 66 + i * 51, 487);
    }
    ofSetColor(muted);
    const auto pair = DropOptics::trace(540, -impact);
    line({-2.5, -impact}, pair.entry);
    line(pair.entry, pair.back);
    line(pair.back, {focus, 0});
    ofSetColor(accent);
    const auto focalPoint = onScreen({focus, 0});
    ofDrawCircle(focalPoint, 3);
    ofDrawBitmapString("540 nm focus", focalPoint.x + 8, focalPoint.y + 20);
    ofDrawBitmapString("Incidence  " + ofToString(green.incidenceDegrees, 1) + " deg", 66, 133);
    ofSetColor(muted);
    ofDrawBitmapString("n1 sin(theta1) = n2 sin(theta2)   n(540 nm) = "
                       + ofToString(green.index, 4), 66, 421);
    ofSetColor(text);
    ofDrawBitmapString("SPECTRAL DISPERSION  /  WAVELENGTH IN NM", 66, 452);
    const auto red = DropOptics::trace(wavelengths.front(), impact).transmitted;
    const auto violet = DropOptics::trace(wavelengths.back(), impact).transmitted;
    const double separation = glm::degrees(std::acos(std::clamp(glm::dot(red, violet), -1.0, 1.0)));
    ofDrawBitmapString("Exit spread  " + ofToString(separation, 2) + " deg", 66, 508);
    ofSetColor(muted);
    ofDrawBitmapString("[ / ]   Change incidence", 66, 534);
}
