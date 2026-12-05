#pragma once

#include <glm/glm.hpp>

namespace DropOptics {
    struct Ray {
        glm::dvec2 entry;
        glm::dvec2 back;
        glm::dvec2 bounceExit;
        glm::dvec2 transmitted;
        glm::dvec2 reflected;
        double index;
        double incidenceDegrees;
    };

    // Normalized air-water sphere. Impact is measured perpendicular to the
    // incident ray in units of the drop radius.
    Ray trace(double wavelengthNm, double impact);
    double focusDistance(const Ray& ray);
}
