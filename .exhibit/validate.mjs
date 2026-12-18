import path from 'node:path'
const sk='C:/Users/shikh/.codex/plugins/cache/openai-primary-runtime/presentations/26.1123.11515/skills/presentations',rt='C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies'
const {finalizePresentation}=await import('file:///'+sk+'/container_tools/artifact_tool_utils.mjs')
const w=path.resolve('..')
await finalizePresentation({workspaceDir:w,candidatePath:path.resolve('extended-loop.pptx'),finalPath:path.join(w,'Exhibition','EVConnect-Canvas.pptx'),explicitTotalSlideCount:12,pythonExecutable:rt+'/python/python.exe',integrityValidatorPath:sk+'/container_tools/inspect_presentation_package_integrity.py',layoutValidatorPath:sk+'/container_tools/inspect_presentation_layout_geometry.py',layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-bullet-geometry','--validate-heading-fit'],requiredNativeTableOwnerSlides:[],requiredNativeChartOwnerSlides:[],fontPolicy:{basis:'design',families:['Georgia','Arial']},verifyArtifactToolImport:true,receiptPath:path.resolve('extended-validation.json')})

