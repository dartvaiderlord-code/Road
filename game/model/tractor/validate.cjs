const fs=require("fs"),validator=require(process.env.GLTF_VALIDATOR_MODULE || "gltf-validator")
validator.validateBytes(new Uint8Array(fs.readFileSync("tractor.glb"))).then(({issues,info})=>console.log(JSON.stringify({issues,stats:{triangles:info.totalTriangleCount,vertices:info.totalVertexCount,drawCalls:info.drawCallCount}},null,2)))
