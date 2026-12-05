#include "DropOptics.h"
#include <algorithm>
#include <cmath>
#include <limits>

namespace {
    glm::dvec2 farSurface(glm::dvec2 point, glm::dvec2 direction) {
        return point - 2.0 * glm::dot(point, direction) * direction;
    }
}

DropOptics::Ray DropOptics::trace(double wavelengthNm, double impact) {
    const double offset = std::clamp(impact, -0.95, 0.95);
    const double wavelengthUm = wavelengthNm / 1000.0;
    // Two-term visible-band approximation for water at room temperature.
    const double index = 1.324 + 0.00312 / (wavelengthUm * wavelengthUm);
    const glm::dvec2 entry(-std::sqrt(1.0 - offset * offset), offset);
    const glm::dvec2 inside = glm::refract(glm::dvec2(1, 0), entry, 1.0 / index);
    const glm::dvec2 back = farSurface(entry, inside);
    const glm::dvec2 reflectedInside = glm::reflect(inside, back);
    const glm::dvec2 bounceExit = farSurface(back, reflectedInside);
    return {
        entry, back, bounceExit,
        glm::refract(inside, -back, index),
        glm::refract(reflectedInside, -bounceExit, index),
        index, glm::degrees(std::asin(std::abs(offset)))
    };
}

double DropOptics::focusDistance(const Ray& ray) {
    // Symmetric rays at ±impact cross on the optical axis.
    if (std::abs(ray.transmitted.y) < 1e-8) {
        return std::numeric_limits<double>::infinity();
    }
    return ray.back.x - ray.back.y * ray.transmitted.x / ray.transmitted.y;
}
