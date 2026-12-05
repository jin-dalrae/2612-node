#pragma once

#include "GlassRenderer.h"

class OpticsHud {
public:
    void draw(GlassRenderer& renderer, bool sweepActive) const;
    void adjustIncidence(double difference);

private:
    void drawDiagram() const;
    double impact = 0.69;
};
