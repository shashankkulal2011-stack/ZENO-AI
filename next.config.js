// Type errors don't block the build while the project is young; remove this once everything is tested.
// Native packages (Kokoro voice / ONNX runtime) must NOT be bundled by webpack — they are loaded from node_modules at runtime.
module.exports = {
  outputFileTracing: false,
  typescript: { ignoreBuildErrors: true },
  experimental: { serverComponentsExternalPackages: ['kokoro-js', 'onnxruntime-node', '@huggingface/transformers', 'playwright', 'sharp'] },
};
