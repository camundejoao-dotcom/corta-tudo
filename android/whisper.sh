#!/usr/bin/env bash
# whisper.sh <NDK> <fonte do whisper.cpp v1.8.7> <saída>: compila o whisper-cli para arm64, versão comum e versão rápida (dotprod + fp16)
set -euo pipefail
NDK=$1 SRC=$2 OUT=$3; mkdir -p "$OUT"
um() { cmake -S "$SRC" -B "$OUT/b-$1" -G Ninja -DCMAKE_TOOLCHAIN_FILE="$NDK/build/cmake/android.toolchain.cmake" -DANDROID_ABI=${ABI:-arm64-v8a} -DANDROID_PLATFORM=android-24 -DANDROID_STL=c++_static -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF -DGGML_LLAMAFILE=OFF -DGGML_CPU_ARM_ARCH="$2" -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF -DCMAKE_EXE_LINKER_FLAGS="-Wl,-z,max-page-size=16384 -s" >/dev/null
  cmake --build "$OUT/b-$1" --target whisper-cli -j2 | tail -1; cp "$OUT/b-$1/bin/whisper-cli" "$OUT/$1"; }
um libwhisper.so armv8-a & um libwhisper82.so armv8.2-a+dotprod+fp16 & wait
