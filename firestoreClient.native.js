import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from '@react-native-firebase/firestore';

const db = getFirestore();

function mapSnapshot(snapshot) {
  return snapshot.docs.map((entry) => ({ ...entry.data(), id: entry.id }));
}

function timestampValue(value) {
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string') return Date.parse(value) || 0;
  return typeof value === 'number' ? value : 0;
}

export function subscribeToPosts(onData, onError) {
  const publicPosts = query(
    collection(db, 'posts'),
    where('visibility', '==', 'public'),
    where('moderationStatus', '==', 'approved')
  );
  const postsById = new Map();
  const claimSubscriptions = new Map();
  const publish = () => {
    onData([...postsById.values()].sort((a, b) => timestampValue(b.createdAt) - timestampValue(a.createdAt)));
  };
  const unsubscribePosts = onSnapshot(publicPosts, (snapshot) => {
    const activeIds = new Set(snapshot.docs.map((entry) => entry.id));
    postsById.forEach((_, id) => {
      if (!activeIds.has(id)) postsById.delete(id);
    });
    claimSubscriptions.forEach((unsubscribe, id) => {
      if (!activeIds.has(id)) {
        unsubscribe();
        claimSubscriptions.delete(id);
      }
    });
    snapshot.docs.forEach((entry) => {
      const post = { ...entry.data(), id: entry.id };
      postsById.set(entry.id, post);
      if (post.isOffer && !claimSubscriptions.has(entry.id)) {
        const unsubscribe = onSnapshot(
          doc(db, 'postClaims', entry.id),
          (claim) => {
            const currentPost = postsById.get(entry.id);
            if (!currentPost) return;
            postsById.set(entry.id, {
              ...currentPost,
              status: claim.exists() ? claim.data().status : (currentPost.status || 'Available'),
              hasClaim: claim.exists()
            });
            publish();
          },
          onError
        );
        claimSubscriptions.set(entry.id, unsubscribe);
      }
    });
    publish();
  }, onError);

  return () => {
    unsubscribePosts();
    claimSubscriptions.forEach((unsubscribe) => unsubscribe());
    claimSubscriptions.clear();
  };
}

export function subscribeToUserPosts(uid, onData, onError) {
  const userPosts = query(collection(db, 'posts'), where('ownerId', '==', uid));
  return onSnapshot(userPosts, (snapshot) => {
    onData(mapSnapshot(snapshot).sort((a, b) => timestampValue(b.createdAt) - timestampValue(a.createdAt)));
  }, onError);
}

export function subscribeToAdmin(uid, onData, onError) {
  return onSnapshot(doc(db, 'admins', uid), (snapshot) => onData(snapshot.exists()), onError);
}

export function subscribeToAdminPosts(onData, onError) {
  return onSnapshot(collection(db, 'posts'), (snapshot) => {
    onData(mapSnapshot(snapshot).sort((a, b) => timestampValue(b.createdAt) - timestampValue(a.createdAt)));
  }, onError);
}

export function subscribeToAdminClaims(onData, onError) {
  return onSnapshot(collection(db, 'postClaims'), (snapshot) => onData(mapSnapshot(snapshot)), onError);
}

export async function getPostById(postId) {
  const snapshot = await getDoc(doc(db, 'posts', postId));
  if (!snapshot.exists()) return null;
  const post = { ...snapshot.data(), id: snapshot.id };
  if (post.isOffer) {
    const claim = await getDoc(doc(db, 'postClaims', postId));
    post.hasClaim = claim.exists();
    if (claim.exists()) post.status = claim.data().status;
  }
  return post;
}

export function subscribeToUser(uid, onData, onError) {
  return onSnapshot(doc(db, 'users', uid), (snapshot) => {
    onData(snapshot.exists() ? snapshot.data() : null);
  }, onError);
}

export async function getUser(uid) {
  const snapshot = await getDoc(doc(db, 'users', uid));
  return snapshot.exists() ? snapshot.data() : null;
}

export async function migrateLegacyPublicPosts(uid, authorName, authorHandle) {
  const ownedPosts = await getDocs(query(collection(db, 'posts'), where('ownerId', '==', uid)));
  const legacyPosts = ownedPosts.docs.filter((entry) => {
    const data = entry.data();
    return data.visibility === 'global' && (!data.authorId || data.authorId === uid);
  });

  for (let offset = 0; offset < legacyPosts.length; offset += 450) {
    const batch = writeBatch(db);
    legacyPosts.slice(offset, offset + 450).forEach((entry) => {
      const data = entry.data();
      batch.update(doc(db, 'posts', entry.id), {
        id: entry.id,
        visibility: 'public',
        authorId: uid,
        ownerId: data.ownerId || uid,
        authorName: data.authorName || data.seekerName || authorName,
        authorHandle: data.authorHandle || authorHandle,
        createdAt: data.createdAt || serverTimestamp(),
        shareEnabled: true,
        approvedCircleMemberIds: [],
        isOffer: data.isOffer === true,
        type: data.isOffer === true ? 'offer' : 'request',
        moderationStatus: data.moderationStatus || 'pending'
      });
    });
    await batch.commit();
  }
}

export function subscribeToNotifications(uid, onData, onError) {
  const notifications = query(
    collection(db, 'users', uid, 'notifications'),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(notifications, (snapshot) => onData(mapSnapshot(snapshot)), onError);
}

export function createNotification(uid, notification, notificationId) {
  const notifications = collection(db, 'users', uid, 'notifications');
  const reference = notificationId
    ? doc(notifications, notificationId)
    : doc(notifications);
  return setDoc(reference, {
    ...notification,
    id: reference.id,
    read: false,
    createdAt: serverTimestamp()
  });
}

export function markNotificationsRead(uid, notificationIds) {
  if (!notificationIds.length) return Promise.resolve();
  const batch = writeBatch(db);
  notificationIds.forEach((id) => {
    batch.update(doc(db, 'users', uid, 'notifications', id), { read: true });
  });
  return batch.commit();
}

export function subscribeToLists(uid, onData, onError) {
  const userLists = query(collection(db, 'lists'), where('ownerId', '==', uid));
  return onSnapshot(userLists, (snapshot) => onData(mapSnapshot(snapshot)), onError);
}

export function subscribeToDiscoverLists(onData, onError) {
  const publicLists = query(collection(db, 'lists'), where('visibility', '==', 'global'));
  return onSnapshot(publicLists, (snapshot) => onData(mapSnapshot(snapshot)), onError);
}

export function subscribeToListItems(listId, onData, onError) {
  return onSnapshot(collection(db, 'lists', listId, 'items'), (snapshot) => onData(mapSnapshot(snapshot)), onError);
}

export function createPost(post) {
  const reference = doc(collection(db, 'posts'));
  return setDoc(reference, { ...post, id: reference.id, createdAt: serverTimestamp() })
    .then(() => reference.id);
}

export function updatePostModeration(postId, moderationStatus) {
  return updateDoc(doc(db, 'posts', postId), { moderationStatus });
}

export function updatePostClaimStatus(postId, status) {
  return updateDoc(doc(db, 'postClaims', postId), { status });
}

export function createOfferClaim(postId) {
  return setDoc(doc(db, 'postClaims', postId), {
    status: 'Claimed',
    createdAt: serverTimestamp()
  });
}

export function saveUser(uid, values) {
  return setDoc(doc(db, 'users', uid), { ...values, updatedAt: serverTimestamp() }, { merge: true });
}

export function createWishlist(uid, list, items, post) {
  const batch = writeBatch(db);
  const postReference = post ? doc(collection(db, 'posts')) : null;
  batch.set(doc(db, 'lists', list.id), {
    ...list,
    ...(postReference ? { postId: postReference.id } : {}),
    ownerId: uid,
    createdAt: serverTimestamp()
  });
  items.forEach((item) => {
    batch.set(doc(db, 'lists', list.id, 'items', item.id), item);
  });
  if (post && postReference) {
    batch.set(postReference, { ...post, id: postReference.id, createdAt: serverTimestamp() });
  }
  return batch.commit().then(() => postReference?.id || null);
}

export function saveListItem(listId, item, summary) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'lists', listId, 'items', item.id), item);
  batch.update(doc(db, 'lists', listId), summary);
  return batch.commit();
}
