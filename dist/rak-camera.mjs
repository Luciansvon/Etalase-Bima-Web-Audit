export function cameraLayout(width,height,narrow,detail,entering=0){
  const aspect=width/height;
  const sideRoom=Math.max(0,Math.min(1,(aspect-.75)/.65));
  const base=narrow?Math.max(1.1,.96/aspect):Math.max(1,1.35/aspect);
  return {
    aspect,
    distance:base*(1+entering*.48),
    shiftX:narrow?-.05:-.25-.18*sideRoom+detail*.13-entering*.12*sideRoom,
    shiftY:narrow?.26+entering*.05:-.045,
  };
}

export function applyCamera(T,camera,pose,layout,scratch){
  const {look,eye}=scratch??{look:new T.Vector3(),eye:new T.Vector3()};
  look.set(...pose.target);
  eye.set(...pose.eye).sub(look).multiplyScalar(layout.distance).add(look);
  camera.aspect=layout.aspect;
  camera.position.copy(eye);
  camera.lookAt(look);
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8]=layout.shiftX;
  camera.projectionMatrix.elements[9]=layout.shiftY;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld();
}
