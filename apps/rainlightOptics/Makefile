OF_ROOT ?= ../../vendor/of

ifeq ($(shell uname -s),Darwin)
    MAC_OS_SDK_ROOT ?= $(shell xcrun --sdk macosx --show-sdk-path)
endif

include $(OF_ROOT)/libs/openFrameworksCompiled/project/makefileCommon/compile.project.mk

ifeq ($(shell uname -s),Darwin)
    ifeq ($(wildcard $(MAC_OS_SDK_ROOT)/System/Library/Frameworks/AGL.framework),)
        # The 0.12.1 make rules still list the legacy AGL framework. This app uses GLFW.
        OF_PROJECT_LDFLAGS := $(subst -framework AGL,,$(OF_PROJECT_LDFLAGS))
    endif
endif
