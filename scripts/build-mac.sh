#!/usr/bin/env bash

# ==============================================================================
# Archilore (筑界) — macOS 打包构建脚本
# ==============================================================================
#
# 用法:
#   ./scripts/build-mac.sh [arm64 | x64 | universal | dir | all] [--skip-build]
#
# 示例:
#   ./scripts/build-mac.sh            # 默认根据当前系统架构打包 (Apple Silicon 为 arm64，Intel 为 x64)
#   ./scripts/build-mac.sh arm64      # 打包 Apple Silicon 版 (DMG + ZIP)
#   ./scripts/build-mac.sh x64        # 打包 Intel x86_64 版 (DMG + ZIP)
#   ./scripts/build-mac.sh universal  # 打包通用二进制 Universal 版
#   ./scripts/build-mac.sh dir        # 仅生成解压目录应用 (用于快速测试，不生成 DMG)
#   ./scripts/build-mac.sh all        # 同时打包 arm64 与 x64
# ==============================================================================

set -eo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

cd "${ROOT_DIR}"

echo "============================================================"
echo "          Archilore (筑界) — macOS 应用打包构建器"
echo "============================================================"

# 检测系统原生架构
HOST_ARCH="$(uname -m)"
TARGET_ARCH=""
SKIP_BUILD=false

for arg in "$@"; do
  case "$arg" in
    --skip-build)
      SKIP_BUILD=true
      ;;
    arm64|x64|universal|dir|all)
      TARGET_ARCH="$arg"
      ;;
    *)
      if [ -z "${TARGET_ARCH}" ] && [ "$arg" != "--skip-build" ]; then
        TARGET_ARCH="$arg"
      fi
      ;;
  esac
done

if [ -z "${TARGET_ARCH}" ] || [ "${TARGET_ARCH}" == "auto" ]; then
  if [ "${HOST_ARCH}" == "arm64" ]; then
    TARGET_ARCH="arm64"
  else
    TARGET_ARCH="x64"
  fi
  echo ">>> 未显式指定架构，已根据系统硬件自动选择: ${TARGET_ARCH}"
fi

# 检查必要的依赖环境
if ! command -v pnpm &> /dev/null; then
  echo "❌ 错误: 未检测到 pnpm，请确保已安装 pnpm！"
  exit 1
fi

echo ">>> 项目根路径: ${ROOT_DIR}"
echo ">>> 目标架构:   ${TARGET_ARCH}"
echo ">>> 宿主架构:   ${HOST_ARCH} (Node: $(node -v) / $(node -p 'process.arch'))"
echo ">>> Pnpm 版本:  $(pnpm -v)"
echo "------------------------------------------------------------"

# 1. 编译前端与主进程代码
if [ "$SKIP_BUILD" = false ]; then
  echo ">>> [步骤 1/2] 正在执行生产编译 (pnpm run build)..."
  pnpm run build
else
  echo ">>> [步骤 1/2] 跳过编译步骤 (--skip-build)"
fi

# 2. 调用 electron-builder 打包
echo ">>> [步骤 2/2] 正在执行 macOS 打包 (${TARGET_ARCH})..."

case "${TARGET_ARCH}" in
  arm64)
    echo ">>> 打包产物: Apple Silicon (arm64)..."
    pnpm exec electron-builder --mac --arm64
    ;;
  x64)
    echo ">>> 打包产物: Intel (x64)..."
    pnpm exec electron-builder --mac --x64
    ;;
  universal)
    echo ">>> 打包产物: Universal (通用二进制)..."
    pnpm exec electron-builder --mac --universal
    ;;
  dir)
    echo ">>> 打包产物: 解压目录应用 (dir)..."
    if [ "${HOST_ARCH}" == "arm64" ]; then
      pnpm exec electron-builder --mac --arm64 --dir
    else
      pnpm exec electron-builder --mac --x64 --dir
    fi
    ;;
  all)
    echo ">>> 打包产物: arm64 与 x64..."
    pnpm exec electron-builder --mac --arm64
    pnpm exec electron-builder --mac --x64
    ;;
  *)
    echo "❌ 错误: 不支持的目标架构 '${TARGET_ARCH}'！支持选项: arm64, x64, universal, dir, all"
    exit 1
    ;;
esac

echo "============================================================"
echo "✅ macOS 打包构建完成！"
echo "------------------------------------------------------------"
echo "产物信息 (dist/):"
ls -lh dist/*.dmg dist/*.zip 2>/dev/null || true
echo "============================================================"
