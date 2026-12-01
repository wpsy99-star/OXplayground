const SDK = 'https://www.gstatic.com/firebasejs/10.12.2';

export async function makeFirebaseNet(config, room, credentials) {
  const [A, Auth, D] = await Promise.all([
    import(SDK + '/firebase-app.js'),
    import(SDK + '/firebase-auth.js'),
    import(SDK + '/firebase-database.js')
  ]);
  const teacher = Boolean(credentials);
  const name = teacher ? 'ai-goldenbell-teacher' : 'ai-goldenbell-student';
  const {emulators, ...webConfig} = config;
  const existing = A.getApps().find(item => item.name === name);
  const app = existing || A.initializeApp(webConfig, name);
  const auth = existing ? Auth.getAuth(app) : Auth.initializeAuth(app, {persistence:Auth.browserSessionPersistence});
  if (emulators && !existing) Auth.connectAuthEmulator(auth, emulators.auth, {disableWarnings:true});
  const db = D.getDatabase(app);
  if (emulators && !existing) D.connectDatabaseEmulator(db, emulators.databaseHost, emulators.databasePort);
  await auth.authStateReady();
  let user = auth.currentUser;
  if (teacher) {
    user = (await Auth.signInWithEmailAndPassword(auth, credentials.email, credentials.password)).user;
    if ((await user.getIdTokenResult(true)).claims.teacher !== true) {
      await Auth.signOut(auth);
      throw new Error('교사 권한이 승인된 계정으로 로그인하세요.');
    }
  } else if (!user?.isAnonymous) {
    user = (await Auth.signInAnonymously(auth)).user;
  }

  const base = 'aiGoldenBell/rooms/' + room;
  const ref = (path = '') => D.ref(db, path ? base + '/' + path : base);
  const ownerRef = ref('owner');
  const owner = (await D.get(ownerRef)).val();
  if (teacher && owner !== user.uid) {
    if (owner) throw new Error('다른 교사가 사용 중인 방 코드입니다.');
    // 규칙이 소유자 덮어쓰기를 막으므로 동시에 개설해도 최초 교사만 성공합니다.
    await D.set(ownerRef, user.uid);
  }
  const initialGame = (await D.get(ref('game'))).val();
  if (!teacher && (!owner || !initialGame || initialGame.closed)) throw new Error('열려 있는 방을 찾을 수 없습니다.');

  let offset = 0;
  const stops = [D.onValue(D.ref(db, '.info/serverTimeOffset'), snap => { offset = snap.val() || 0; })];
  const childAll = (path, cb) => {
    const target = ref(path);
    const stop = [
      D.onChildAdded(target, snap => cb(snap.key, snap.val())),
      D.onChildChanged(target, snap => cb(snap.key, snap.val())),
      D.onChildRemoved(target, snap => cb(snap.key, null))
    ];
    return () => stop.forEach(unsubscribe => unsubscribe());
  };
  const putPresence = async (path, data) => {
    const target = ref(path);
    await D.onDisconnect(target).remove();
    await D.set(target, data);
  };

  return {
    playerId:user.uid,
    initialGame,
    init(){},
    onPlayer(cb){ stops.push(childAll('players', cb)); },
    onGame(cb){ stops.push(D.onValue(ref('game'), snap => cb(snap.val()))); },
    onCheers(cb){ stops.push(childAll('cheers', cb)); },
    put(id, data){ return putPresence('players/' + id, data); },
    patch(id, data){ return D.update(ref('players/' + id), data); },
    del(id){ return D.remove(ref('players/' + id)); },
    putGame(game){ return D.set(ref('game'), game); },
    publishQuestion(game, secret){ return D.update(ref(), {game, secret}); },
    async getSecret(){ return (await D.get(ref('secret'))).val(); },
    async getBank(){ return (await D.get(D.ref(db, 'aiGoldenBell/bank'))).val() || []; },
    async getMyBank(){ return (await D.get(D.ref(db, 'aiGoldenBell/teacherBanks/' + user.uid))).val() || []; },
    saveMyBank(bank){ return D.set(D.ref(db, 'aiGoldenBell/teacherBanks/' + user.uid), bank); },
    putBoard(round, id, data){ return D.set(ref(`boards/${round}/${id}`), data); },
    onBoards(round, cb){ return childAll('boards/' + round, cb); },
    putCheer(id, data){ return putPresence('cheers/' + id, data); },
    clearBoards(){ return D.remove(ref('boards')); },
    clearRoom(){ return D.remove(ref()); },
    dispose(){ stops.forEach(unsubscribe => unsubscribe()); },
    now(){ return Date.now() + offset; }
  };
}
