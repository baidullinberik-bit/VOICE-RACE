
function syncPlayers(room) {
  if (!scene || !clock) return;

  const list = room.players || [];

  list.forEach((player, i) => {
    const lane = (i % 7) -
      (Math.min(list.length, 7) - 1) / 2;

    const progress = Math.max(
      0,
      Math.min(100, Number(player.progress) || 0)
    ) / 100;

    const targetZ = 13 - progress * 76;
    const targetX = lane * 2.7;

    let car = cars.get(player.id);

    // Көлік бірден бастапқы сөреге орналасады
    if (!car) {
      car = makeCar(player.car, i, player.name);

      car.position.set(targetX, 0.02, 13);
      car.visible = true;

      scene.add(car);
      cars.set(player.id, car);
    }

    // Көлік ешқашан бастапқы нүктеге кері сырғымайды
    car.position.x = THREE.MathUtils.lerp(
      car.position.x,
      targetX,
      0.28
    );

    car.position.y =
      0.02 + Math.sin(clock.elapsedTime * 5 + i) * 0.025;

    // Тек алға қарай қозғалады
    car.position.z = Math.min(
      car.position.z,
      targetZ
    );

    car.visible = true;
    car.rotation.y = 0;

    car.scale.setScalar(
      list.length > 14 ? 0.72 : 1
    );
  });

  for (const [id, car] of cars) {
    if (!list.some(player => player.id === id)) {
      scene.remove(car);
      cars.delete(id);
    }
  }
}
