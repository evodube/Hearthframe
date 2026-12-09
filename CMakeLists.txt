cmake_minimum_required(VERSION 3.24)
project(Hearthframe VERSION 0.19.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 23)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# ---- CommonLibSSE-NG (git submodule: alandtse/CommonLibVR, branch ng - the maintained NG; knows the 1.6.1130+ layouts) ----
# Only the Skyrim SE / AE runtimes; no VR and no unit tests.
set(ENABLE_SKYRIM_SE ON CACHE BOOL "" FORCE)
set(ENABLE_SKYRIM_AE ON CACHE BOOL "" FORCE)
set(ENABLE_SKYRIM_VR OFF CACHE BOOL "" FORCE)
set(BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(COMMONLIB_ENABLE_IPO OFF CACHE BOOL "" FORCE)
add_subdirectory(extern/CommonLibSSE-NG EXCLUDE_FROM_ALL)
include(extern/CommonLibSSE-NG/cmake/CommonLibSSE.cmake)

# ---- other dependencies (vcpkg) ----
find_package(imgui CONFIG REQUIRED)
find_package(nlohmann_json CONFIG REQUIRED)
find_path(STB_INCLUDE_DIRS "stb_image.h" REQUIRED)

add_commonlibsse_plugin(${PROJECT_NAME}
    AUTHOR "evodube"
    USE_ADDRESS_LIBRARY
    SOURCES src/main.cpp src/Gallery.cpp src/Wall.cpp src/Dds.cpp src/Theme.cpp src/Ui.cpp src/Risa.cpp src/Hub.cpp src/Lang.cpp src/Web.cpp src/GameCursor.cpp)

# (after add_commonlibsse_plugin: FindZLIB's regexes leave CMAKE_MATCH_* behind, which CommonLib's version parsing
# would read as the plugin version's fourth number)
find_package(ZLIB REQUIRED)

target_include_directories(${PROJECT_NAME} PRIVATE src extern/risa extern/hearthhub ${STB_INCLUDE_DIRS})  # RisaMenuIntegrationAPI.h, HearthhubAPI.h
target_precompile_headers(${PROJECT_NAME} PRIVATE src/PCH.h)
target_compile_definitions(${PROJECT_NAME} PRIVATE NOMINMAX WIN32_LEAN_AND_MEAN)
target_link_libraries(${PROJECT_NAME} PRIVATE imgui::imgui nlohmann_json::nlohmann_json ZLIB::ZLIB d3d11 dxgi dinput8 dxguid windowscodecs ole32 shell32 uuid)

if (MSVC)
    target_compile_options(${PROJECT_NAME} PRIVATE /utf-8 /permissive- /Zc:preprocessor)
    target_link_options(${PROJECT_NAME} PRIVATE "$<$<CONFIG:Release>:/DEBUG:FULL;/OPT:REF;/OPT:ICF>")
endif()
