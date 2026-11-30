import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  ScrollView, 
  TouchableOpacity, 
  StatusBar, 
  TextInput, 
  Dimensions, 
  Modal, 
  Alert, 
  Share, 
  Image,
  Switch,
  AppState,
  KeyboardAvoidingView, 
  Platform 
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import {
  getAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  sendEmailVerification,
  sendPasswordResetEmail,
  reload,
  updateProfile,
  signInWithGoogle,
  startPhoneVerification,
  PhoneAuthProvider,
  linkWithCredential
} from './authClient';
import {
  createNotification,
  createOfferClaim,
  createPost,
  createWishlist,
  getPostById,
  getUser,
  markNotificationsRead,
  migrateLegacyPublicPosts,
  saveListItem,
  saveUser,
  subscribeToAdmin,
  subscribeToAdminClaims,
  subscribeToAdminPosts,
  subscribeToDiscoverLists,
  subscribeToListItems,
  subscribeToLists,
  subscribeToNotifications,
  subscribeToPosts,
  subscribeToUser,
  subscribeToUserPosts,
  updatePostClaimStatus,
  updatePostModeration
} from './firestoreClient';
import {
  COOLDOWN_SECONDS,
  MAX_CODE_ATTEMPTS,
  normalizePhone,
  isValidPhone,
  isValidEmail,
  validatePassword,
  friendlyError,
  isFullyVerified
} from './authHelpers';

const { width } = Dimensions.get('window');

// Anti-cash keyword list
const ANTI_CASH_KEYWORDS = [
  'account number', 'acct number', 'acct no', 'account no', 
  'cash transfer', 'send money', 'wire money', 'send cash', 
  'give me cash', 'opay', 'palmpay', 'kuda', 'moniepoint', 
  'bank transfer', 'payout', 'bank acct', 'nuban', 'send naira'
];

const CATEGORY_OPTIONS = ['Tech', 'Books', 'Gadgets', 'Home', 'Wedding', 'Emergency', 'More'];

function normalizeMerchantUrl(value) {
  const trimmed = value.trim();
  if (!trimmed) return '';

  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const match = normalized.match(/^https?:\/\/([^/?#\s]+)(?:[/?#][^\s]*)?$/i);
  if (!match) return null;

  const hostname = match[1].split('@').pop().split(':')[0];
  if (!hostname || !hostname.includes('.') || hostname.startsWith('.') || hostname.endsWith('.')) return null;
  return normalized;
}

function getListSummary(items) {
  const total = items.length;
  const bought = items.filter((item) => item.status === 'Bought').length;
  const reserved = items.filter((item) => item.status === 'Reserved').length;
  const progress = total > 0 ? (bought + reserved * 0.5) / total : 0;
  return {
    wishes: total,
    bought,
    reserved,
    progress: Math.min(progress, 1),
    completion: `${Math.round(progress * 100)}%`
  };
}

function formatActivityTime(timestamp) {
  const date = timestamp?.toDate?.() || (timestamp ? new Date(timestamp) : null);
  if (!date || Number.isNaN(date.getTime())) return 'Just now';

  const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function MainApp() {
  const insets = useSafeAreaInsets();

  const [themeMode, setThemeMode] = useState('dark');
  const isDark = themeMode === 'dark';
  const currency = '₦';

  const [profile, setProfile] = useState(null);
  const [authenticatedUser, setAuthenticatedUser] = useState(null);
  const [userProfileLoaded, setUserProfileLoaded] = useState(false);
  const [firestoreError, setFirestoreError] = useState('');
  const [notifications, setNotifications] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userPosts, setUserPosts] = useState([]);
  const [adminPosts, setAdminPosts] = useState([]);
  const [adminClaims, setAdminClaims] = useState([]);
  const [moderatingPostId, setModeratingPostId] = useState('');
  const [updatingClaimPostId, setUpdatingClaimPostId] = useState('');
  const [isEditProfileModalOpen, setIsEditProfileModalOpen] = useState(false);
  const [editProfileName, setEditProfileName] = useState('');
  const [editProfileHandle, setEditProfileHandle] = useState('');
  const [editProfileLocation, setEditProfileLocation] = useState('');

  const authDisplayName = authenticatedUser?.displayName || 'Wishora member';
  const currentUser = profile || {
    id: authenticatedUser?.uid || '',
    name: authDisplayName,
    email: authenticatedUser?.email || '',
    handle: `@${authDisplayName.toLowerCase().replace(/\s+/g, '')}`,
    avatar: authDisplayName.slice(0, 2).toUpperCase(),
    location: '',
    role: 'Personal'
  };
  const [isLoggedOut, setIsLoggedOut] = useState(true);

  // Auth Screen State
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup' | 'forgot'
  const [authName, setAuthName] = useState('');
  const [authNickname, setAuthNickname] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authDateOfBirth, setAuthDateOfBirth] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPass, setAuthConfirmPass] = useState('');
  const [authVerificationStep, setAuthVerificationStep] = useState(false);
  const [authVerificationId, setAuthVerificationId] = useState('');
  const [authVerificationCode, setAuthVerificationCode] = useState('');
  const [authPhoneE164, setAuthPhoneE164] = useState('');
  const [authEmailMessage, setAuthEmailMessage] = useState('');
  const [authEmailError, setAuthEmailError] = useState('');
  const [authPhoneError, setAuthPhoneError] = useState('');
  const [authEmailCooldown, setAuthEmailCooldown] = useState(0);
  const [authSmsCooldown, setAuthSmsCooldown] = useState(0);
  const [authBusy, setAuthBusy] = useState(false);
  const [authPhoneBusy, setAuthPhoneBusy] = useState(false);
  const [authPendingProfile, setAuthPendingProfile] = useState(null);
  const authPendingProfileRef = useRef(null);
  const [, refreshAuthState] = useState(0);
  const authCodeAttempts = useRef(0);
  const authCompletionHandled = useRef(false);
  const legacyPostMigrationStarted = useRef(new Set());

  // Navigation
  const [currentScreen, setCurrentScreen] = useState('feed'); // 'home' | 'discover' | 'feed' | 'alerts' | 'profile' | 'admin' | 'create' | 'detail' | 'support_chat' | 'money_box'
  const [selectedListId, setSelectedListId] = useState('');

  // Wishora Wallet State (Escrow Ring-Fenced)
  const [walletBalance, setWalletBalance] = useState(524000.00);
  const [walletTransactions, setWalletTransactions] = useState([
    {
      id: 'tx-1',
      type: 'debit',
      amount: 523900.58,
      date: 'November 2, 2026 11:42 AM',
      description: 'Escrow Merchant Payout for Renewed MacBook Air M2 - IKQQ',
      balanceAfter: 524000.00
    },
    {
      id: 'tx-2',
      type: 'credit',
      amount: 145000.00,
      date: 'October 30, 2026 04:15 PM',
      description: 'Community Wish Sponsorship via Paystack Escrow',
      balanceAfter: 1047900.58
    }
  ]);
  const [isVirtualAccountModalOpen, setIsVirtualAccountModalOpen] = useState(false);

  // Global Feed Category Filter
  const [feedCategoryFilter, setFeedCategoryFilter] = useState('All');
  const [discoverCategory, setDiscoverCategory] = useState('');
  const [discoverCustomCategory, setDiscoverCustomCategory] = useState('');

  // Lists, Wishes & Offers
  const [myLists, setMyLists] = useState([]);
  const [discoverLists, setDiscoverLists] = useState([]);
  const [itemsByList, setItemsByList] = useState({});
  const [globalWishes, setGlobalWishes] = useState([]);
  const [sharedPost, setSharedPost] = useState(null);
  const [isSharedPostOpen, setIsSharedPostOpen] = useState(false);

  // Create Form State
  const [postMode, setPostMode] = useState('wish'); // 'wish' | 'help'
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newMerchantUrl, setNewMerchantUrl] = useState('');
  const [newVisibility, setNewVisibility] = useState('public');
  const [newCategory, setNewCategory] = useState('Tech');
  const [customWishCategory, setCustomWishCategory] = useState('');
  
  // Community Offer Specific State
  const [offerCategory, setOfferCategory] = useState('Tech');
  const [customOfferCategory, setCustomOfferCategory] = useState('');
  const [offerImage, setOfferImage] = useState(null);
  const [composerFeedback, setComposerFeedback] = useState(null);

  // Recipient Claim & Delivery Fee Modal
  const [selectedOfferForClaim, setSelectedOfferForClaim] = useState(null);
  const [claimRecipientName, setClaimRecipientName] = useState('');
  const [claimRecipientPhone, setClaimRecipientPhone] = useState('');
  const [claimRecipientAddress, setClaimRecipientAddress] = useState('');
  const [claimRecipientNotes, setClaimRecipientNotes] = useState('');
  const [isClaimSuccessModalOpen, setIsClaimSuccessModalOpen] = useState(false);
  const [claimOtpCode, setClaimOtpCode] = useState('');

  // New Item Modal
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemStore, setNewItemStore] = useState('');
  const [newItemEmoji, setNewItemEmoji] = useState('🎁');

  // Profile Settings Toggles
  const [settingsPush, setSettingsPush] = useState(true);
  const [settingsPriceAlerts, setSettingsPriceAlerts] = useState(true);
  const [settingsPrivateCircle, setSettingsPrivateCircle] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryStreet, setDeliveryStreet] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('');
  const [deliveryState, setDeliveryState] = useState('');
  const selectedPostVisibility = settingsPrivateCircle || newVisibility === 'private_circle'
    ? 'private_circle'
    : 'public';

  // Modals
  const [isTermsModalOpen, setIsTermsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  // Support Chat
  const [chatMessages, setChatMessages] = useState([
    { id: '1', sender: 'agent', text: 'Welcome to Wishora Support. How can we help with escrow verification, community offers, or gift deliveries today?', time: 'Just now' }
  ]);
  const [chatInput, setChatInput] = useState('');

  const saveDeliveryAddress = () => {
    if (!deliveryStreet.trim() || !deliveryCity.trim() || !deliveryState.trim()) {
      Alert.alert('Address Incomplete', 'Enter the street address, city, and state before saving.');
      return;
    }

    const address = `${deliveryStreet.trim()}, ${deliveryCity.trim()}, ${deliveryState.trim()}`;
    setDeliveryAddress(address);
    if (authenticatedUser?.uid) {
      saveUser(authenticatedUser.uid, { deliveryAddress: address }).catch((error) => {
        console.error('Failed to save delivery address:', error);
        Alert.alert('Save Failed', 'Your delivery address could not be saved. Please try again.');
      });
    }
  };

  const clearDeliveryAddress = () => {
    setDeliveryAddress('');
    setDeliveryStreet('');
    setDeliveryCity('');
    setDeliveryState('');
    if (authenticatedUser?.uid) {
      saveUser(authenticatedUser.uid, { deliveryAddress: '' }).catch((error) => {
        console.error('Failed to clear delivery address:', error);
        Alert.alert('Save Failed', 'Your delivery address could not be cleared. Please try again.');
      });
    }
  };

  const updateUserSetting = (field, value, setValue) => {
    setValue(value);
    if (authenticatedUser?.uid) {
      saveUser(authenticatedUser.uid, { [field]: value }).catch((error) => {
        console.error(`Failed to save user setting ${field}:`, error);
        Alert.alert('Save Failed', 'Your preference could not be saved. Please try again.');
      });
    }
  };

  const persistActivityNotification = async (uid, notification, notificationId) => {
    if (!uid) return;
    try {
      await createNotification(uid, notification, notificationId);
    } catch (error) {
      console.error('Failed to save activity notification:', error);
      setFirestoreError('An activity notification could not be saved.');
    }
  };

  const writeActivityNotification = (notification, notificationId) => (
    persistActivityNotification(authenticatedUser?.uid, notification, notificationId)
  );

  const handleMarkNotificationsRead = async () => {
    const unreadIds = notifications.filter((item) => !item.read).map((item) => item.id);
    if (!authenticatedUser?.uid || !unreadIds.length) return;
    try {
      await markNotificationsRead(authenticatedUser.uid, unreadIds);
    } catch (error) {
      console.error('Failed to mark activity notifications as read:', error);
      setFirestoreError('Activity notifications could not be marked as read.');
    }
  };

  const openEditProfile = () => {
    setEditProfileName(currentUser.name || '');
    setEditProfileHandle(currentUser.handle || '');
    setEditProfileLocation(currentUser.location || '');
    setIsEditProfileModalOpen(true);
  };

  const handleSaveProfile = async () => {
    const name = editProfileName.trim();
    if (!name) {
      Alert.alert('Name Required', 'Enter your full name before saving your profile.');
      return;
    }
    if (!authenticatedUser?.uid) {
      Alert.alert('Sign In Required', 'Sign in before editing your profile.');
      return;
    }

    const handleValue = editProfileHandle.trim().replace(/^@+/, '').replace(/\s+/g, '_');
    const handle = `@${handleValue || name.toLowerCase().replace(/\s+/g, '_')}`;
    const location = editProfileLocation.trim();
    const updatedProfile = {
      ...currentUser,
      id: authenticatedUser.uid,
      name,
      handle,
      nickname: handle.slice(1),
      location,
      avatar: name.slice(0, 2).toUpperCase()
    };

    try {
      if (getAuth().currentUser) {
        await updateProfile(getAuth().currentUser, { displayName: name });
      }
      await saveUser(authenticatedUser.uid, {
        name,
        username: handle,
        handle,
        nickname: updatedProfile.nickname,
        location,
        email: updatedProfile.email || authenticatedUser.email || '',
        phone: updatedProfile.phone || '',
        dateOfBirth: updatedProfile.dateOfBirth || ''
      });
      setProfile(updatedProfile);
      setUserProfileLoaded(true);
      setIsEditProfileModalOpen(false);
    } catch (error) {
      console.error('Failed to save profile changes:', error);
      setFirestoreError('Your profile changes could not be fully saved. Please try again.');
      Alert.alert('Save Failed', 'Your profile could not be saved to Firebase Auth and Firestore. Please try again.');
    }
  };

  const openDeliveryAddressInMaps = async () => {
    if (!deliveryAddress.trim()) {
      Alert.alert('Delivery Address Needed', 'Enter a delivery address first.');
      return;
    }

    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(deliveryAddress.trim())}`;
    try {
      await Linking.openURL(mapsUrl);
    } catch (error) {
      console.error('Unable to open Google Maps for the delivery address:', error);
      Alert.alert('Unable to Open Maps', 'Please try again or check that a browser is available.');
    }
  };

  // ============================================================================
  // UNIVERSAL & DEEP LINK HANDLING
  // ============================================================================
  const handleDeepLink = useCallback((url) => {
    if (!url) return;
    try {
      const parsed = Linking.parse(url);
      const path = parsed.path || '';
      const isWishLink = path.startsWith('wish/') || path.includes('/wish/');
      const isOfferLink = path.startsWith('offer/') || path.includes('/offer/');
      if (!isWishLink && !isOfferLink) return;
      const id = path.split(isWishLink ? 'wish/' : 'offer/')[1];
      if (!id) return;

      getPostById(id).then((post) => {
        if (!post) {
          Alert.alert('Post Unavailable', 'This post may have been removed or its share link is no longer available.');
          return;
        }
        setCurrentScreen('feed');
        setSharedPost(post);
        setIsSharedPostOpen(true);
      }).catch((error) => {
        console.error('Failed to open shared Wishora post:', error);
        Alert.alert('Post Unavailable', 'You do not have access to this post, or it could not be loaded.');
      });
    } catch (e) {
      console.log('Error parsing deep link:', e);
    }
  }, []);

  useEffect(() => {
    // Initial deep link
    Linking.getInitialURL().then(url => {
      if (url) handleDeepLink(url);
    });

    // Deep link event listener
    const subscription = Linking.addEventListener('url', (event) => {
      handleDeepLink(event.url);
    });

    return () => subscription.remove();
  }, [handleDeepLink]);

  const theme = useMemo(() => ({
    isDark,
    bg: isDark ? '#07070A' : '#F8FAFC',
    card: isDark ? '#14141C' : '#FFFFFF',
    surface: isDark ? '#101014' : '#FFFFFF',
    surfaceSubtle: isDark ? '#1C1C24' : '#F1F5F9',
    border: isDark ? '#2A2A35' : '#E2E8F0',
    borderSubtle: isDark ? '#22222C' : '#F1F5F9',
    text: isDark ? '#FFFFFF' : '#0F172A',
    textSecondary: isDark ? '#E4E4E7' : '#334155',
    textDim: isDark ? '#A1A1AA' : '#475569',
    textMuted: isDark ? '#71717A' : '#64748B',
    textFaint: isDark ? '#52525B' : '#94A3B8',
    primary: '#4F46E5',
    primarySubtle: isDark ? '#24213D' : '#EEF2FF',
    accentGreen: isDark ? '#34D399' : '#059669',
    accentGreenSubtle: isDark ? '#102A23' : '#ECFDF5',
    shadow: isDark ? 'rgba(0, 0, 0, 0.3)' : 'rgba(15, 23, 42, 0.06)'
  }), [isDark]);

  const formatMoney = (amt) => {
    return `${currency}${Number(amt).toLocaleString()}`;
  };

  // ============================================================================
  // IMAGE PICKER FOR COMMUNITY OFFERS
  // ============================================================================
  const handlePickOfferImage = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Please allow camera roll access to upload a picture of the item you want to give away.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.85,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setOfferImage(result.assets[0].uri);
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to pick image from photo gallery.');
    }
  };

  // ============================================================================
  // SHARE HANDLER (GENERATES CANONICAL UNIVERSAL LINKS)
  // ============================================================================
  const handleShareItem = async (item) => {
    try {
      const isCommunityOffer = item.isOffer;
      const shareUrl = isCommunityOffer 
        ? `https://wishora.ng/offer/${item.id}` 
        : `https://wishora.ng/wish/${item.id}`;

      const shareMessage = isCommunityOffer
        ? `🎁 Community Giveaway on Wishora: "${item.title}". Claim this item or view details: ${shareUrl}`
        : `✨ Help support my milestone wish on Wishora: "${item.title}". Protected by Wishora Escrow: ${shareUrl}`;

      await Share.share({
        title: item.title,
        message: shareMessage,
        url: shareUrl
      });
    } catch (error) {
      console.log('Error sharing item:', error);
    }
  };

  // ============================================================================
  // AUTH HANDLERS
  // ============================================================================
  const handlePickProfileImage = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Please allow photo library access to choose a profile picture.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85
      });

      if (!result.canceled && result.assets?.length) {
        const profileImage = result.assets[0].uri;
        const updatedProfile = { ...currentUser, profileImage };
        setProfile(updatedProfile);
        if (authenticatedUser?.uid) {
          saveUser(authenticatedUser.uid, { profileImage }).catch((error) => {
            console.error('Failed to save profile image reference:', error);
            Alert.alert('Save Failed', 'Your profile picture could not be saved. Please try again.');
          });
        }
      }
    } catch (error) {
      console.error('Failed to select profile picture:', error);
      Alert.alert('Image Selection Failed', 'Unable to select a profile picture. Please try again.');
    }
  };

  const finishVerifiedAuth = async () => {
    const user = getAuth().currentUser;
    if (!isFullyVerified(user, Platform.OS !== 'web') || authCompletionHandled.current) return false;

    authCompletionHandled.current = true;
    let savedUser = null;
    try {
      savedUser = await getUser(user.uid);
    } catch (error) {
      console.error('Failed to load saved profile before sign-in completion:', error);
      setFirestoreError('Could not load your saved profile. Check your connection and Firestore access.');
    }

    const details = authPendingProfileRef.current || authPendingProfile || {};
    const savedProfile = Array.isArray(savedUser?.profiles)
      ? savedUser.profiles.find((item) => item.id === user.uid)
      : null;
    const displayName = details.name || savedUser?.name || savedProfile?.name || user.displayName || 'Wishora member';
    const nickname = details.nickname || savedUser?.nickname || savedProfile?.nickname || '';
    const handle = details.handle || savedUser?.username || savedUser?.handle || savedProfile?.handle ||
      (nickname ? `@${nickname}` : `@${displayName.toLowerCase().replace(/\s+/g, '')}`);
    const profile = {
      ...savedProfile,
      id: user.uid,
      name: displayName,
      nickname,
      email: user.email || savedUser?.email || details.email || '',
      phone: user.phoneNumber || savedUser?.phone || details.phone || '',
      dateOfBirth: details.dateOfBirth || savedUser?.dateOfBirth || savedProfile?.dateOfBirth || '',
      location: details.location || savedUser?.location || savedProfile?.location || '',
      profileImage: savedUser?.profileImage || savedProfile?.profileImage || '',
      handle,
      avatar: displayName.slice(0, 2).toUpperCase(),
      role: 'Personal'
    };

    setProfile(profile);
    setUserProfileLoaded(true);
    try {
      await saveUser(user.uid, {
        name: profile.name,
        username: profile.handle,
        handle: profile.handle,
        nickname: profile.nickname,
        location: profile.location,
        email: profile.email,
        phone: profile.phone,
        dateOfBirth: profile.dateOfBirth,
        profileImage: profile.profileImage || ''
      });
    } catch (error) {
      console.error('Failed to save authenticated user profile:', error);
      setFirestoreError('Could not save your profile. Check your Firestore access and try again.');
    }
    if (user.displayName !== displayName) {
      try {
        await updateProfile(user, { displayName });
      } catch (error) {
        console.error('Failed to update Firebase Auth display name:', error);
        setFirestoreError('Your profile was saved, but the Firebase Auth display name could not be updated.');
      }
    }
    setAuthVerificationStep(false);
    setAuthPendingProfile(null);
    authPendingProfileRef.current = null;
    setIsLoggedOut(false);
    setCurrentScreen('feed');
    return true;
  };

  const checkAuthEmailVerification = async (silent = false) => {
    const user = getAuth().currentUser;
    if (!user) return;
    try {
      await reload(user);
      refreshAuthState((value) => value + 1);
      const current = getAuth().currentUser;
      if (current?.emailVerified) {
        setAuthEmailMessage('Email verified.');
        setAuthEmailError('');
        await finishVerifiedAuth();
      } else if (!silent) {
        setAuthEmailMessage('Not verified yet. Open the link in your email, then check again.');
      }
    } catch (error) {
      if (!silent) setAuthEmailError(friendlyError(error));
    }
  };

  const resendAuthEmail = async () => {
    const user = getAuth().currentUser;
    if (!user || authEmailCooldown > 0) return;
    setAuthEmailError('');
    setAuthEmailMessage('');
    try {
      await sendEmailVerification(user);
      setAuthEmailCooldown(COOLDOWN_SECONDS);
      setAuthEmailMessage('Verification email sent. Check your inbox and spam folder.');
    } catch (error) {
      setAuthEmailError(friendlyError(error));
    }
  };

  const linkVerifiedPhone = async (verificationId, code) => {
    const user = getAuth().currentUser;
    if (!user) {
      setAuthPhoneError('Your sign-in session expired. Please sign in and try again.');
      return;
    }
    setAuthBusy(true);
    setAuthPhoneError('');
    try {
      const credential = PhoneAuthProvider.credential(verificationId, code);
      await linkWithCredential(user, credential);
      await reload(user);
      refreshAuthState((value) => value + 1);
      await finishVerifiedAuth();
    } catch (error) {
      if (error?.code === 'auth/invalid-verification-code') {
        authCodeAttempts.current += 1;
        if (authCodeAttempts.current >= MAX_CODE_ATTEMPTS) {
          setAuthVerificationId('');
          setAuthVerificationCode('');
          setAuthPhoneError('Too many wrong codes. Request a new code.');
        } else {
          const remaining = MAX_CODE_ATTEMPTS - authCodeAttempts.current;
          setAuthPhoneError(`${friendlyError(error)} (${remaining} ${remaining === 1 ? 'try' : 'tries'} left)`);
        }
      } else {
        if (error?.code === 'auth/code-expired' || error?.code === 'auth/session-expired') {
          setAuthVerificationId('');
          setAuthVerificationCode('');
        }
        setAuthPhoneError(friendlyError(error));
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const startAuthPhoneVerification = (rawNumber, forceResend = false) => {
    const phone = normalizePhone(rawNumber);
    if (!isValidPhone(phone)) {
      setAuthPhoneError(friendlyError({ code: 'auth/invalid-phone-number' }));
      return;
    }
    if (forceResend && authSmsCooldown > 0) return;

    setAuthPhoneE164(phone);
    setAuthPhoneError('');
    setAuthPhoneBusy(true);
    try {
      startPhoneVerification(getAuth(), phone, forceResend, {
        onSent: (verificationId) => {
          authCodeAttempts.current = 0;
          setAuthVerificationId(verificationId);
          setAuthVerificationCode('');
          setAuthSmsCooldown(COOLDOWN_SECONDS);
          setAuthPhoneBusy(false);
        },
        onVerified: (snapshot) => {
          setAuthVerificationId(snapshot.verificationId);
          if (snapshot.code) {
            setAuthPhoneBusy(false);
            linkVerifiedPhone(snapshot.verificationId, snapshot.code);
          } else {
            setAuthPhoneBusy(false);
          }
        },
        onError: (error) => {
          setAuthPhoneBusy(false);
          setAuthPhoneError(friendlyError(error));
        }
      });
    } catch (error) {
      setAuthPhoneBusy(false);
      setAuthPhoneError(friendlyError(error));
    }
  };

  const submitAuthPhoneCode = () => {
    const digits = authVerificationCode.replace(/\D/g, '');
    if (digits.length !== 6) {
      setAuthPhoneError('Enter the 6-digit code from the SMS.');
      return;
    }
    linkVerifiedPhone(authVerificationId, digits);
  };

  const handleEmailAuth = async () => {
    const cleanEmail = authEmail.trim();
    if (!isValidEmail(cleanEmail)) {
      Alert.alert('Invalid Email', friendlyError({ code: 'auth/invalid-email' }));
      return;
    }
    if (!authPassword.trim()) {
      Alert.alert('Missing Password', 'Please enter your password.');
      return;
    }

    setAuthBusy(true);
    authCompletionHandled.current = false;
    try {
      const auth = getAuth();
      if (authMode === 'signup') {
        if (!authName.trim()) {
          Alert.alert('Missing Name', 'Please enter your full name.');
          return;
        }
        const phone = normalizePhone(authPhone);
        if (!isValidPhone(phone)) {
          Alert.alert('Valid Phone Number Required', friendlyError({ code: 'auth/invalid-phone-number' }));
          return;
        }
        const passwordError = validatePassword(authPassword);
        if (passwordError) {
          Alert.alert('Password Too Short', passwordError);
          return;
        }
        const dateParts = authDateOfBirth.trim().split('/');
        const [day, month, year] = dateParts.map(Number);
        const birthDate = new Date(year, month - 1, day);
        if (
          dateParts.length !== 3 ||
          !day || !month || !year ||
          birthDate.getFullYear() !== year ||
          birthDate.getMonth() !== month - 1 ||
          birthDate.getDate() !== day ||
          birthDate > new Date()
        ) {
          Alert.alert('Valid Date of Birth Required', 'Enter your date of birth in DD/MM/YYYY format.');
          return;
        }
        if (authPassword !== authConfirmPass) {
          Alert.alert('Password Mismatch', 'Your passwords do not match.');
          return;
        }

        const nickname = authNickname.trim().replace(/^@+/, '').replace(/\s+/g, '_');
        const profile = {
          name: authName.trim(),
          nickname,
          handle: `@${nickname || authName.trim().toLowerCase().replace(/\s+/g, '_')}`,
          email: cleanEmail,
          phone,
          dateOfBirth: authDateOfBirth.trim(),
          location: ''
        };
        const credential = await createUserWithEmailAndPassword(auth, cleanEmail, authPassword);
        authPendingProfileRef.current = profile;
        setAuthPendingProfile(profile);
        setAuthPhone(phone);
        setAuthPhoneE164('');
        setAuthVerificationId('');
        setAuthVerificationCode('');
        setAuthEmailError('');
        setAuthPhoneError('');
        setAuthEmailMessage('');
        setAuthVerificationStep(true);
        setIsLoggedOut(true);

        try {
          await updateProfile(credential.user, { displayName: profile.name });
        } catch (error) {
          setAuthEmailError(`Your account was created, but the profile name could not be saved: ${friendlyError(error)}`);
        }
        try {
          await saveUser(credential.user.uid, {
            name: profile.name,
            username: profile.handle,
            handle: profile.handle,
            nickname: profile.nickname,
            email: profile.email,
            phone: profile.phone,
            dateOfBirth: profile.dateOfBirth,
            location: profile.location
          });
        } catch (error) {
          console.error('Failed to save new user profile:', error);
          setFirestoreError('Your account was created, but your profile could not be saved.');
        }
        try {
          await createNotification(credential.user.uid, {
            type: 'welcome',
            title: 'Welcome to Wishora',
            message: 'Your account is ready. Create a wishlist or explore your community feed.'
          }, 'welcome');
        } catch (error) {
          console.error('Failed to save welcome notification:', error);
          setFirestoreError('Your account was created, but its welcome activity could not be saved.');
        }
        try {
          await sendEmailVerification(credential.user);
          setAuthEmailCooldown(COOLDOWN_SECONDS);
          setAuthEmailMessage('Verification email sent. Check your inbox and spam folder.');
        } catch (error) {
          setAuthEmailError(friendlyError(error));
        }
        startAuthPhoneVerification(phone);
        return;
      }

      const credential = await signInWithEmailAndPassword(auth, cleanEmail, authPassword);
      const user = credential.user;
      authPendingProfileRef.current = null;
      setAuthPendingProfile(null);
      if (isFullyVerified(user, Platform.OS !== 'web')) {
        await finishVerifiedAuth();
        return;
      }

      setAuthVerificationStep(true);
      setIsLoggedOut(true);
      setAuthEmailError('');
      setAuthPhoneError('');
      if (!user.emailVerified) {
        try {
          await sendEmailVerification(user);
          setAuthEmailCooldown(COOLDOWN_SECONDS);
          setAuthEmailMessage('Verification email sent. Check your inbox and spam folder.');
        } catch (error) {
          setAuthEmailError(friendlyError(error));
        }
      }
      if (!user.phoneNumber) {
        setAuthPhone('');
        setAuthPhoneE164('');
        setAuthVerificationId('');
      } else {
        await finishVerifiedAuth();
      }
    } catch (error) {
      console.error('Firebase email sign-in failed:', {
        code: error?.code || 'unknown',
        nativeErrorCode: error?.nativeErrorCode ?? null,
        nativeErrorMessage: error?.nativeErrorMessage ?? null
      });
      Alert.alert('Sign-in Failed', friendlyError(error));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleAuth = async () => {
    setAuthBusy(true);
    authCompletionHandled.current = false;
    try {
      const credential = await signInWithGoogle(getAuth());
      if (!credential) return;

      const user = credential.user;
      authPendingProfileRef.current = null;
      setAuthPendingProfile(null);
      setAuthEmailError('');
      setAuthPhoneError('');
      setAuthEmailMessage(user.emailVerified ? 'Google has verified your email address.' : '');

      if (isFullyVerified(user, Platform.OS !== 'web')) {
        await finishVerifiedAuth();
        return;
      }

      setAuthPhone(user.phoneNumber || '');
      setAuthPhoneE164('');
      setAuthVerificationId('');
      setAuthVerificationCode('');
      setAuthVerificationStep(true);
      setIsLoggedOut(true);
    } catch (error) {
      if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(error?.code)) return;
      console.error('Firebase Google sign-in failed:', {
        code: error?.code || 'unknown',
        nativeErrorCode: error?.nativeErrorCode ?? null,
        nativeErrorMessage: error?.nativeErrorMessage ?? null
      });
      Alert.alert('Google Sign-in Failed', friendlyError(error));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAuthSignOut = async () => {
    try {
      await firebaseSignOut(getAuth());
      authCompletionHandled.current = false;
      setAuthVerificationStep(false);
      setAuthPendingProfile(null);
      authPendingProfileRef.current = null;
      setAuthVerificationId('');
      setAuthVerificationCode('');
      setAuthPhoneE164('');
      setIsLoggedOut(true);
      setAuthMode('login');
    } catch (error) {
      Alert.alert('Sign-out Failed', friendlyError(error));
    }
  };

  useEffect(() => {
    if (authEmailCooldown <= 0) return undefined;
    const timer = setTimeout(() => setAuthEmailCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [authEmailCooldown]);

  useEffect(() => {
    if (authSmsCooldown <= 0) return undefined;
    const timer = setTimeout(() => setAuthSmsCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [authSmsCooldown]);

  useEffect(() => {
    if (!authVerificationStep) return undefined;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkAuthEmailVerification(true);
    });
    return () => subscription.remove();
  }, [authVerificationStep]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(getAuth(), (user) => {
      setAuthenticatedUser(user || null);
      setIsAdmin(false);
      setUserPosts([]);
      setAdminPosts([]);
      setAdminClaims([]);
      setUserProfileLoaded(false);
      setFirestoreError('');
      if (!user) {
        setProfile(null);
        setNotifications([]);
        setMyLists([]);
        setDiscoverLists([]);
        setItemsByList({});
        setGlobalWishes([]);
        setSelectedListId('');
        setAuthVerificationStep(false);
        setIsLoggedOut(true);
        return;
      }

      if (isFullyVerified(user, Platform.OS !== 'web')) {
        setAuthVerificationStep(false);
        setIsLoggedOut(false);
        setCurrentScreen('feed');
        return;
      }

      setAuthVerificationStep(true);
      setIsLoggedOut(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const uid = authenticatedUser?.uid;
    if (!uid) return undefined;

    let active = true;
    let unsubscribeAdminPosts = () => {};
    let unsubscribeAdminClaims = () => {};
    const stopAdminSubscriptions = () => {
      unsubscribeAdminPosts();
      unsubscribeAdminClaims();
      unsubscribeAdminPosts = () => {};
      unsubscribeAdminClaims = () => {};
    };
    const handleFirestoreError = (error) => {
      const code = error?.code || 'unknown';
      console.error(`Firestore subscription failed (${code}):`, error);
      if (active) setFirestoreError(`Could not load saved Wishora content (Firestore error: ${code}). Check your connection and Firestore access.`);
    };

    const unsubscribePosts = subscribeToPosts((posts) => {
      if (active) setGlobalWishes(posts);
    }, handleFirestoreError);
    const unsubscribeUserPosts = subscribeToUserPosts(uid, (posts) => {
      if (active) setUserPosts(posts);
    }, handleFirestoreError);
    const unsubscribeAdmin = subscribeToAdmin(uid, (admin) => {
      if (!active) return;
      setIsAdmin(admin);
      stopAdminSubscriptions();
      if (!admin) {
        setCurrentScreen((screen) => screen === 'admin' ? 'feed' : screen);
        setAdminPosts([]);
        setAdminClaims([]);
        return;
      }
      unsubscribeAdminPosts = subscribeToAdminPosts((posts) => {
        if (active) setAdminPosts(posts);
      }, handleFirestoreError);
      unsubscribeAdminClaims = subscribeToAdminClaims((claims) => {
        if (active) setAdminClaims(claims);
      }, handleFirestoreError);
    }, handleFirestoreError);

    const unsubscribeUser = subscribeToUser(uid, (data) => {
      if (!active) return;
      const details = authPendingProfileRef.current || {};
      const legacyPrimaryProfile = Array.isArray(data?.profiles)
        ? data.profiles.find((item) => item.id === uid)
        : null;
      const name = details.name || data?.name || legacyPrimaryProfile?.name ||
        authenticatedUser.displayName || 'Wishora member';
      const rawHandle = details.handle || data?.username || data?.handle || legacyPrimaryProfile?.handle;
      const handle = rawHandle
        ? (rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`)
        : `@${name.toLowerCase().replace(/\s+/g, '_')}`;
      const profile = {
        ...legacyPrimaryProfile,
        id: uid,
        name,
        nickname: data?.nickname || legacyPrimaryProfile?.nickname || details.nickname || '',
        handle,
        location: data?.location || legacyPrimaryProfile?.location || details.location || '',
        email: data?.email || authenticatedUser.email || details.email || '',
        phone: data?.phone || authenticatedUser.phoneNumber || details.phone || '',
        dateOfBirth: data?.dateOfBirth || legacyPrimaryProfile?.dateOfBirth || details.dateOfBirth || '',
        profileImage: data?.profileImage || legacyPrimaryProfile?.profileImage || '',
        avatar: name.slice(0, 2).toUpperCase(),
        role: 'Personal'
      };
      setProfile(profile);
      setUserProfileLoaded(true);
      if (!data?.legacyPostVisibilityMigrated && !legacyPostMigrationStarted.current.has(uid)) {
        legacyPostMigrationStarted.current.add(uid);
        migrateLegacyPublicPosts(uid, profile.name, profile.handle)
          .then(() => saveUser(uid, { legacyPostVisibilityMigrated: true }))
          .catch((error) => {
            legacyPostMigrationStarted.current.delete(uid);
            console.error('Failed to migrate legacy public posts:', error);
            if (active) setFirestoreError('Some older public posts could not be made compatible with the new visibility settings.');
          });
      }
      if (!data?.name || !data?.handle || !data?.username) {
        saveUser(uid, {
          name: profile.name,
          username: profile.handle,
          handle: profile.handle,
          nickname: profile.nickname,
          location: profile.location,
          email: profile.email,
          phone: profile.phone,
          dateOfBirth: profile.dateOfBirth,
          profileImage: profile.profileImage
        }).catch((error) => {
          console.error('Failed to initialize user profile in Firestore:', error);
          if (active) setFirestoreError('Could not save your profile. Check your Firestore access and try again.');
        });
      }

      setDeliveryAddress(data?.deliveryAddress || '');
      const [street = '', city = '', region = ''] = (data?.deliveryAddress || '').split(', ');
      setDeliveryStreet(street);
      setDeliveryCity(city);
      setDeliveryState(region);
      setSettingsPush(data?.settingsPush ?? true);
      setSettingsPriceAlerts(data?.settingsPriceAlerts ?? true);
      setSettingsPrivateCircle(data?.settingsPrivateCircle ?? false);
    }, handleFirestoreError);

    const unsubscribeNotifications = subscribeToNotifications(uid, (items) => {
      if (active) setNotifications(items);
    }, handleFirestoreError);

    const unsubscribeLists = subscribeToLists(uid, (lists) => {
      if (!active) return;
      setMyLists(lists);
      setSelectedListId((current) => (
        lists.some((list) => list.id === current) ? current : (lists[0]?.id || '')
      ));
    }, handleFirestoreError);

    const unsubscribeDiscoverLists = subscribeToDiscoverLists((lists) => {
      if (active) setDiscoverLists(lists);
    }, handleFirestoreError);

    return () => {
      active = false;
      unsubscribePosts();
      unsubscribeUserPosts();
      unsubscribeAdmin();
      stopAdminSubscriptions();
      unsubscribeUser();
      unsubscribeNotifications();
      unsubscribeLists();
      unsubscribeDiscoverLists();
    };
  }, [authenticatedUser]);

  const listIds = useMemo(
    () => [...new Set([...myLists, ...discoverLists].map((list) => list.id))].join('|'),
    [myLists, discoverLists]
  );
  useEffect(() => {
    const uid = authenticatedUser?.uid;
    const ids = listIds ? listIds.split('|') : [];
    if (!uid || !ids.length) return undefined;

    const unsubscribes = ids.map((listId) => subscribeToListItems(listId, (items) => {
      setItemsByList((previous) => ({ ...previous, [listId]: items }));
    }, (error) => {
      const code = error?.code || 'unknown';
      console.error(`Firestore item subscription failed for list ${listId} (${code}):`, error);
      setFirestoreError(`Could not load wishlist items (Firestore error: ${code}). Check your connection and Firestore access.`);
    }));

    return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
  }, [authenticatedUser?.uid, listIds]);

  // ============================================================================
  // POST WISH OR COMMUNITY OFFER (WITH STRICT ANTI-CASH & ESCROW ENFORCEMENT)
  // ============================================================================
  const reportPublishFailure = (error, postType) => {
    const code = String(error?.code || 'unknown');
    const authUid = getAuth().currentUser?.uid || 'null';
    const paths = error?.firestorePaths?.join(', ') || 'no Firestore write was attempted';
    const isPermissionDenied = code === 'permission-denied' || code.endsWith('/permission-denied');
    const detail = isPermissionDenied
      ? `Permission denied for ${paths}. auth.currentUser?.uid: ${authUid}.`
      : `Firestore error: ${code}. Path(s): ${paths}. auth.currentUser?.uid: ${authUid}.`;
    console.error(`Failed to publish ${postType}. ${detail}`, error);
    setComposerFeedback({
      type: 'error',
      message: `Your ${postType} could not be published. ${detail} Check your sign-in and Firestore rules, then try again.`
    });
  };

  const handleCreatePost = async () => {
    setComposerFeedback(null);
    if (!authenticatedUser?.uid) {
      setComposerFeedback({ type: 'error', message: 'Please sign in before creating a wish or community offer.' });
      return;
    }
    if (!userProfileLoaded) {
      setComposerFeedback({ type: 'error', message: 'Your saved profile is still loading. Please wait a moment and try again.' });
      return;
    }
    if (!newTitle.trim()) {
      setComposerFeedback({ type: 'error', message: 'Add a title before publishing your post.' });
      return;
    }

    const category = postMode === 'wish'
      ? (newCategory === 'More' ? customWishCategory.trim() : newCategory)
      : (offerCategory === 'More' ? customOfferCategory.trim() : offerCategory);
    if (!category) {
      setComposerFeedback({ type: 'error', message: 'Enter a custom category before publishing.' });
      return;
    }

    let merchantUrl = '';
    if (postMode === 'wish') {
      if (!newMerchantUrl.trim()) {
        setComposerFeedback({ type: 'error', message: 'Add a merchant or store item link to publish this wish.' });
        return;
      }
      merchantUrl = normalizeMerchantUrl(newMerchantUrl);
      if (!merchantUrl) {
        setComposerFeedback({ type: 'error', message: 'Enter a valid merchant link, such as cdcare.com or https://cdcare.com.' });
        return;
      }
      if (merchantUrl !== newMerchantUrl.trim()) setNewMerchantUrl(merchantUrl);
    }

    // STRICT ANTI-CASH CHECK
    const combinedText = `${newTitle} ${newSubtitle} ${merchantUrl}`.toLowerCase();
    const hasCashViolation = ANTI_CASH_KEYWORDS.some(kw => combinedText.includes(kw));

    if (hasCashViolation) {
      setComposerFeedback({
        type: 'error',
        message: 'Cash transfers and bank account details are not allowed. Wishes must be for verifiable physical items, education fees, or merchant services.'
      });
      return;
    }

    if (postMode === 'wish') {
      // Clean amount
      const cleanAmt = Number(newAmount.replace(/[^0-9]/g, '')) || 50000;

      const newWish = {
        isOffer: false,
        type: 'request',
        moderationStatus: 'pending',
        authorId: authenticatedUser.uid,
        authorName: currentUser.name,
        authorHandle: currentUser.handle,
        ownerId: authenticatedUser.uid,
        seekerName: currentUser.name,
        seekerAvatar: currentUser.avatar,
        verified: true,
        location: currentUser.location || '',
        visibility: selectedPostVisibility,
        shareEnabled: true,
        approvedCircleMemberIds: [],
        title: newTitle.trim(),
        category,
        merchantUrl,
        description: newSubtitle.trim() || 'Excited to share this wish with my community! Escrow protected fulfillment.',
        targetAmount: cleanAmt,
        fundedAmount: 0,
        supporters: 0,
        urgent: false
      };

      // Also create a personal registry list
      const newList = {
        id: String(Date.now()),
        ownerId: authenticatedUser.uid,
        ownerName: currentUser.name,
        ownerAvatar: currentUser.avatar,
        tag: category,
        title: newTitle.trim(),
        subtitle: newSubtitle.trim() || 'Personal registry list',
        progress: 0,
        wishes: 1,
        reserved: 0,
        bought: 0,
        completion: '0%',
        avatars: [currentUser.avatar],
        visibility: selectedPostVisibility === 'public' ? 'global' : 'circle'
      };
      const newItem = {
        id: `item-${Date.now()}`,
        emoji: '🎁',
        name: newTitle.trim(),
        store: merchantUrl,
        price: cleanAmt,
        status: 'Open',
        color: '#EF4444'
      };

      let postId;
      try {
        postId = await createWishlist(authenticatedUser.uid, newList, [newItem], newWish);
      } catch (error) {
        reportPublishFailure(error, 'wish');
        return;
      }
      if (selectedPostVisibility === 'private_circle') {
        setSharedPost({ ...newWish, id: postId });
        setIsSharedPostOpen(true);
      }
      await writeActivityNotification({
        type: 'wish_created',
        title: 'Wish published',
        message: `Your wish “${newTitle.trim()}” was added to your wishlist.`
      }, `wish-${newList.id}`);
    } else {
      // COMMUNITY OFFER CREATION
      const newOffer = {
        isOffer: true,
        type: 'offer',
        moderationStatus: 'pending',
        authorId: authenticatedUser.uid,
        authorName: currentUser.name,
        authorHandle: currentUser.handle,
        ownerId: authenticatedUser.uid,
        seekerName: currentUser.name,
        seekerAvatar: currentUser.avatar,
        verified: true,
        location: currentUser.location || '',
        visibility: selectedPostVisibility,
        shareEnabled: true,
        approvedCircleMemberIds: [],
        title: newTitle.trim(),
        category,
        description: newSubtitle.trim() || 'Community item giveaway. Free to claim; recipient covers escrow delivery fee.',
        imageUrl: offerImage || 'https://images.unsplash.com/photo-1513151233558-d860c5398176?w=600&auto=format&fit=crop&q=80',
        deliveryFee: 3500,
        status: 'Available',
        urgent: false
      };

      let postId;
      try {
        postId = await createPost(newOffer);
      } catch (error) {
        reportPublishFailure(error, 'offer');
        return;
      }
      if (selectedPostVisibility === 'private_circle') {
        setSharedPost({ ...newOffer, id: postId });
        setIsSharedPostOpen(true);
      }
      await writeActivityNotification({
        type: 'offer_created',
        title: selectedPostVisibility === 'public' ? 'Community offer posted' : 'Private offer posted',
        message: selectedPostVisibility === 'public'
          ? `Your offer “${newTitle.trim()}” is now available to the community.`
          : `Your private offer “${newTitle.trim()}” was published.`
      });
    }

    // Reset fields
    setNewTitle('');
    setNewSubtitle('');
    setNewAmount('');
    setNewMerchantUrl('');
    setNewVisibility('public');
    setNewCategory('Tech');
    setCustomWishCategory('');
    setOfferCategory('Tech');
    setCustomOfferCategory('');
    setOfferImage(null);
    setComposerFeedback(null);
    setCurrentScreen('feed');
  };

  // ============================================================================
  // RECIPIENT CLAIM & ESCROW DELIVERY FEE CHECKOUT
  // ============================================================================
  const handleProceedClaim = async () => {
    if (!authenticatedUser?.uid) {
      Alert.alert('Sign In Required', 'Sign in before claiming a community offer.');
      return;
    }
    if (!claimRecipientName.trim() || !claimRecipientPhone.trim() || !claimRecipientAddress.trim()) {
      Alert.alert('Shipping Details Needed', 'Please provide your full recipient name, contact phone number, and physical delivery address.');
      return;
    }

    // Generate random 4-digit verification OTP
    const generatedOtp = `WSH-${Math.floor(1000 + Math.random() * 9000)}`;
    setClaimOtpCode(generatedOtp);

    if (selectedOfferForClaim) {
      const ownerId = selectedOfferForClaim.authorId || selectedOfferForClaim.ownerId;
      if (ownerId === authenticatedUser.uid) {
        Alert.alert('Your Offer', 'You cannot claim your own community offer.');
        return;
      }
      try {
        await createOfferClaim(selectedOfferForClaim.id);
      } catch (error) {
        console.error('Failed to save offer claim:', error);
        Alert.alert('Claim Failed', 'This offer may already have been claimed, or the claim could not be saved.');
        return;
      }
      if (ownerId && ownerId !== authenticatedUser.uid) {
        await persistActivityNotification(ownerId, {
          type: 'offer_claimed',
          title: 'Your community offer was claimed',
          message: `${claimRecipientName.trim()} claimed “${selectedOfferForClaim.title || 'your offer'}”.`,
          relatedPostId: selectedOfferForClaim.id
        }, `claim-${selectedOfferForClaim.id}`);
      }
    }

    setIsClaimSuccessModalOpen(true);
  };

  // Add Item to existing list
  const handleAddItem = async () => {
    if (activeList?.ownerId !== authenticatedUser?.uid) {
      Alert.alert('Read Only', 'You can only add items to your own registries.');
      return;
    }
    if (!newItemName.trim() || !newItemPrice.trim()) {
      Alert.alert('Missing Details', 'Please provide an item name and estimated price.');
      return;
    }
    const cleanPrice = Number(newItemPrice.replace(/[^0-9]/g, '')) || 15000;
    const newItem = {
      id: `item-${Date.now()}`,
      emoji: newItemEmoji || '🎁',
      name: newItemName.trim(),
      store: newItemStore.trim() || 'Verified Merchant Store',
      price: cleanPrice,
      status: 'Open',
      color: '#EF4444'
    };

    const currentItems = itemsByList[selectedListId] || [];
    const updated = [newItem, ...currentItems];
    try {
      await saveListItem(selectedListId, newItem, getListSummary(updated));
    } catch (error) {
      console.error('Failed to save wishlist item:', error);
      Alert.alert('Save Failed', 'Your wishlist item could not be saved. Check your connection and try again.');
      return;
    }

    setNewItemName('');
    setNewItemPrice('');
    setNewItemStore('');
    setIsAddItemModalOpen(false);
  };

  const toggleItemStatus = async (itemId) => {
    if (activeList?.ownerId !== authenticatedUser?.uid) {
      Alert.alert('Read Only', 'You can only update items in your own registries.');
      return;
    }
    const currentItems = itemsByList[selectedListId] || [];
    const updated = currentItems.map(item => {
      if (item.id === itemId) {
        let nextStatus = 'Reserved';
        let nextColor = '#4F46E5';
        if (item.status === 'Open') {
          nextStatus = 'Reserved';
          nextColor = '#4F46E5';
        } else if (item.status === 'Reserved') {
          nextStatus = 'Bought';
          nextColor = '#059669';
        } else {
          nextStatus = 'Open';
          nextColor = '#EF4444';
        }
        return { ...item, status: nextStatus, color: nextColor };
      }
      return item;
    });

    const updatedItem = updated.find((item) => item.id === itemId);
    if (!updatedItem) return;
    try {
      await saveListItem(selectedListId, updatedItem, getListSummary(updated));
    } catch (error) {
      console.error('Failed to update wishlist item status:', error);
      Alert.alert('Update Failed', 'The item status could not be saved. Check your connection and try again.');
    }
  };

  const handleSendChatMessage = () => {
    if (!chatInput.trim()) return;
    const userMsg = { id: String(Date.now()), sender: 'user', text: chatInput.trim(), time: 'Just now' };
    setChatMessages(prev => [...prev, userMsg]);
    setChatInput('');

    setTimeout(() => {
      let replyText = 'Thank you for reaching out to Wishora Support! Our support team ensures all deliveries and escrow releases follow strict OTP verification.';
      const lower = userMsg.text.toLowerCase();
      if (lower.includes('escrow') || lower.includes('protect')) {
        replyText = '🛡️ Wishora Escrow Guarantee: Your funds and delivery fees remain locked in secure escrow until the recipient physically receives their gift and verifies with the 4-digit OTP.';
      } else if (lower.includes('cash') || lower.includes('transfer') || lower.includes('account number')) {
        replyText = '⚠️ Non-Cash Policy: To eliminate fraud, Wishora strictly prohibits direct cash transfers or soliciting bank accounts. All funds are paid directly to verified merchants or logistics partners.';
      } else if (lower.includes('offer') || lower.includes('giveaway')) {
        replyText = '🤝 Community Offers allow users to give away physical items! The recipient enters their shipping details and covers the flat logistics fee via Paystack escrow.';
      }
      const agentMsg = { id: String(Date.now() + 1), sender: 'agent', text: replyText, time: 'Just now' };
      setChatMessages(prev => [...prev, agentMsg]);
    }, 700);
  };

  const moderatePost = async (postId, moderationStatus) => {
    if (!isAdmin) return;
    setModeratingPostId(postId);
    try {
      await updatePostModeration(postId, moderationStatus);
    } catch (error) {
      console.error('Failed to update post moderation status:', error);
      Alert.alert('Moderation Failed', friendlyError(error));
    } finally {
      setModeratingPostId('');
    }
  };

  const updateClaimStatus = async (postId, status) => {
    if (!isAdmin) return;
    setUpdatingClaimPostId(postId);
    try {
      await updatePostClaimStatus(postId, status);
    } catch (error) {
      console.error('Failed to update claim status:', error);
      Alert.alert('Claim Update Failed', friendlyError(error));
    } finally {
      setUpdatingClaimPostId('');
    }
  };

  // Filtered Global Wishes & Community Offers
  const filteredGlobalWishes = useMemo(() => {
    if (feedCategoryFilter === 'All') return globalWishes;
    if (feedCategoryFilter === 'Community Offers') return globalWishes.filter(w => w.isOffer);
    if (feedCategoryFilter === 'Wishes') return globalWishes.filter(w => !w.isOffer);
    return globalWishes.filter(w => (w.category || '').toLowerCase().includes(feedCategoryFilter.toLowerCase()));
  }, [globalWishes, feedCategoryFilter]);

  const pendingAdminPosts = useMemo(
    () => adminPosts.filter((post) => post.moderationStatus === 'pending'),
    [adminPosts]
  );
  const claimStatusByPostId = useMemo(
    () => new Map(adminClaims.map((claim) => [claim.id, claim.status])),
    [adminClaims]
  );

  const filteredDiscoverLists = useMemo(() => {
    const filter = discoverCategory === 'More' ? discoverCustomCategory.trim() : discoverCategory;
    if (!filter) return discoverLists;
    const normalizedFilter = filter.toLowerCase();
    return discoverLists.filter((list) =>
      `${list.tag || ''} ${list.title || ''} ${list.subtitle || ''}`.toLowerCase().includes(normalizedFilter)
    );
  }, [discoverLists, discoverCategory, discoverCustomCategory]);

  const activeList = myLists.find(l => l.id === selectedListId) ||
    discoverLists.find(l => l.id === selectedListId) ||
    myLists[0];
  const activeItems = itemsByList[selectedListId] || [];

  const verificationUser = getAuth().currentUser;
  const verificationEmailOk = !!verificationUser?.emailVerified;
  const verificationPhoneOk = !!verificationUser?.phoneNumber ||
    (Array.isArray(verificationUser?.providerData) &&
      verificationUser.providerData.some((provider) => provider.providerId === 'phone'));

  if (isLoggedOut && authVerificationStep) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.authSpaciousContainer} keyboardShouldPersistTaps="handled">
            <Text style={[styles.authBrandTitle, { color: theme.text, marginBottom: 8 }]}>Verify your account</Text>
            <Text style={[styles.authTagline, { color: theme.textDim, marginBottom: 20 }]}>
              {Platform.OS === 'web'
                ? 'Confirm your email to continue. SMS verification is optional on web.'
                : 'Confirm your email and phone number before continuing.'}
            </Text>

            <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, padding: 18 }]}>
              <Text style={[styles.authFieldLabel, { color: theme.textSecondary }]}>Email</Text>
              <Text style={{ color: theme.text, marginTop: 6 }}>{verificationUser?.email || authEmail}</Text>
              <Text style={{ color: verificationEmailOk ? '#16A34A' : theme.textDim, marginTop: 8 }}>
                {verificationEmailOk
                  ? 'Email verified'
                  : 'Open the verification link we sent, then return here.'}
              </Text>
              {!!authEmailMessage && <Text style={{ color: theme.primary, marginTop: 8 }}>{authEmailMessage}</Text>}
              {!!authEmailError && <Text style={{ color: '#DC2626', marginTop: 8 }}>{authEmailError}</Text>}
              <TouchableOpacity
                style={[styles.primaryActionButton, { marginTop: 14, opacity: authBusy ? 0.6 : 1 }]}
                onPress={() => checkAuthEmailVerification(false)}
                disabled={authBusy}
              >
                <Text style={styles.primaryActionButtonText}>I’ve verified, check again</Text>
              </TouchableOpacity>
              {Platform.OS === 'web' && verificationEmailOk && (
                <TouchableOpacity
                  style={[styles.primaryActionButton, { marginTop: 8 }]}
                  onPress={finishVerifiedAuth}
                  disabled={authBusy}
                >
                  <Text style={styles.primaryActionButtonText}>Continue to Wishora</Text>
                </TouchableOpacity>
              )}
              {!verificationEmailOk && (
                <TouchableOpacity
                  style={[styles.primaryActionButton, { marginTop: 8, backgroundColor: theme.surfaceSubtle, opacity: authEmailCooldown > 0 ? 0.6 : 1 }]}
                  onPress={resendAuthEmail}
                  disabled={authEmailCooldown > 0 || authBusy}
                >
                  <Text style={{ color: theme.text, fontWeight: '700' }}>
                    {authEmailCooldown > 0 ? `Resend email in ${authEmailCooldown}s` : 'Resend email'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, padding: 18, marginTop: 14 }]}>
              <Text style={[styles.authFieldLabel, { color: theme.textSecondary }]}>
                {Platform.OS === 'web' ? 'Phone (optional on web)' : 'Phone'}
              </Text>
              {verificationPhoneOk ? (
                <Text style={{ color: '#16A34A', marginTop: 8 }}>
                  Verified: {verificationUser?.phoneNumber}
                </Text>
              ) : (
                <>
                  <Text style={{ color: theme.textDim, marginTop: 6, marginBottom: 8 }}>
                    {authVerificationId
                      ? `Enter the 6-digit code sent to ${authPhoneE164}.`
                      : 'We’ll send a 6-digit code by SMS.'}
                  </Text>
                  {authVerificationId ? (
                    <>
                      <TextInput
                        style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                        placeholder="6-digit SMS code"
                        placeholderTextColor={theme.textFaint}
                        value={authVerificationCode}
                        onChangeText={(value) => setAuthVerificationCode(value.replace(/\D/g, '').slice(0, 6))}
                        keyboardType="number-pad"
                        maxLength={6}
                        autoComplete="sms-otp"
                      />
                      {!!authPhoneError && <Text style={{ color: '#DC2626', marginTop: 8 }}>{authPhoneError}</Text>}
                      <TouchableOpacity
                        style={[styles.primaryActionButton, { marginTop: 12, opacity: authBusy ? 0.6 : 1 }]}
                        onPress={submitAuthPhoneCode}
                        disabled={authBusy}
                      >
                        <Text style={styles.primaryActionButtonText}>{authBusy ? 'Verifying…' : 'Verify code'}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.primaryActionButton, { marginTop: 8, backgroundColor: theme.surfaceSubtle, opacity: authSmsCooldown > 0 || authBusy || authPhoneBusy ? 0.6 : 1 }]}
                        onPress={() => startAuthPhoneVerification(authPhoneE164, true)}
                        disabled={authSmsCooldown > 0 || authBusy || authPhoneBusy}
                      >
                        <Text style={{ color: theme.text, fontWeight: '700' }}>
                          {authSmsCooldown > 0 ? `Resend code in ${authSmsCooldown}s` : 'Resend code'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ alignSelf: 'center', padding: 12, marginTop: 4 }}
                        onPress={() => {
                          setAuthVerificationId('');
                          setAuthVerificationCode('');
                          setAuthPhoneE164('');
                          setAuthPhoneError('');
                        }}
                      >
                        <Text style={{ color: theme.primary, fontWeight: '700' }}>Use a different number</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <>
                      <TextInput
                        style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                        placeholder="0801 234 5678 or +2348012345678"
                        placeholderTextColor={theme.textFaint}
                        value={authPhone}
                        onChangeText={setAuthPhone}
                        keyboardType="phone-pad"
                        autoComplete="tel"
                      />
                      {!!authPhoneError && <Text style={{ color: '#DC2626', marginTop: 8 }}>{authPhoneError}</Text>}
                      <TouchableOpacity
                        style={[styles.primaryActionButton, { marginTop: 12, opacity: authBusy || authPhoneBusy ? 0.6 : 1 }]}
                        onPress={() => startAuthPhoneVerification(authPhone)}
                        disabled={authBusy || authPhoneBusy}
                      >
                        <Text style={styles.primaryActionButtonText}>{authPhoneBusy ? 'Sending code…' : 'Send SMS code'}</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </>
              )}
            </View>

            <TouchableOpacity style={{ alignSelf: 'center', padding: 16 }} onPress={handleAuthSignOut}>
              <Text style={{ color: theme.primary, fontWeight: '700' }}>Back to sign in</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ============================================================================
  // LOGGED OUT AUTH SCREEN
  // ============================================================================
  if (isLoggedOut) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.authSpaciousContainer} showsVerticalScrollIndicator={false}>
            <View style={styles.authHeroSection}>
              <View style={[styles.liquidAppIcon, { backgroundColor: theme.primarySubtle, borderColor: theme.border }]}>
                <Ionicons name="sparkles" size={36} color={theme.primary} />
              </View>
              <Text style={[styles.authBrandTitle, { color: theme.text }]}>WISHORA</Text>
              <Text style={[styles.authTagline, { color: theme.textDim }]}>
                Universal Gift Registry & Escrow Community for Nigeria
              </Text>
            </View>

            <View style={[styles.liquidSlidePillTrack, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}>
              <TouchableOpacity 
                style={[styles.liquidSlidePillTab, authMode === 'login' && styles.liquidSlidePillActive]}
                onPress={() => setAuthMode('login')}
              >
                <Text style={[styles.liquidSlidePillText, authMode === 'login' && styles.liquidSlidePillTextActive]}>
                  Sign In
                </Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.liquidSlidePillTab, authMode === 'signup' && styles.liquidSlidePillActive]}
                onPress={() => setAuthMode('signup')}
              >
                <Text style={[styles.liquidSlidePillText, authMode === 'signup' && styles.liquidSlidePillTextActive]}>
                  Create Account
                </Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border }]}>
              {authMode === 'signup' && (
                <View style={styles.authFieldSpacing}>
                  <Text style={[styles.authFieldLabel, { color: theme.textSecondary }]}>Full Name</Text>
                  <View style={[styles.authInputBox, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}>
                    <Ionicons name="person-outline" size={19} color={theme.textDim} style={{ marginRight: 10 }} />
                    <TextInput 
                      style={[styles.authTextInput, { color: theme.text }]}
                      placeholder="e.g. Kehinde Falore"
                      placeholderTextColor={theme.textFaint}
                      value={authName}
                      onChangeText={setAuthName}
                    />
                  </View>
                </View>
              )}

              {authMode === 'signup' && (
                <View style={styles.authFieldSpacing}>
                  <Text style={[styles.authFieldLabel, { color: theme.textSecondary }]}>Nickname (optional)</Text>
                  <View style={[styles.authInputBox, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}>
                    <Text style={{ color: theme.textDim, fontSize: 17, fontWeight: '700', marginRight: 10 }}>@</Text>
                    <TextInput
                      style={[styles.authTextInput, { color: theme.text }]}
                      placeholder="e.g. kehinde"
                      placeholderTextColor={theme.textFaint}
                      autoCapitalize="none"
                      value={authNickname}
                      onChangeText={setAuthNickname}
                    />
                  </View>
                  <Text style={{ color: theme.textFaint, fontSize: 12, marginTop: 6 }}>
                    Shown below your full name in your profile and settings.
                  </Text>
                </View>
              )}

              {authMode === 'signup' && (
                <>
                  <View style={styles.authFieldSpacing}>
                    <Text style={[styles.authFieldLabel, { color: theme.textSecondary }]}>Phone Number</Text>
                    <View style={[styles.authInputBox, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}>
                      <Ionicons name="call-outline" size={19} color={theme.textDim} style={{ marginRight: 10 }} />
                      <TextInput
                        style={[styles.authTextInput, { color: theme.text }]}
                        placeholder="+234 801 234 5678"
                        placeholderTextColor={theme.textFaint}
                        keyboardType="phone-pad"
                        value={authPhone}
                        onChangeText={setAuthPhone}
                      />
                    </View>
                  </View>

                  <View style={styles.authFieldSpacing}>
                    <Text style={[styles.authFieldLabel, { color: theme.textSecondary }]}>Date of Birth</Text>
                    <View style={[styles.authInputBox, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}>
                      <Ionicons name="calendar-outline" size={19} color={theme.textDim} style={{ marginRight: 10 }} />
                      <TextInput
                        style={[styles.authTextInput, { color: theme.text }]}
                        placeholder="DD/MM/YYYY"
                        placeholderTextColor={theme.textFaint}
                        keyboardType="number-pad"
                        value={authDateOfBirth}
                        onChangeText={value => {
                          const digits = value.replace(/\D/g, '').slice(0, 8);
                          const formatted = digits.length > 4
                            ? `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
                            : digits.length > 2
                              ? `${digits.slice(0, 2)}/${digits.slice(2)}`
                              : digits;
                          setAuthDateOfBirth(formatted);
                        }}
                        maxLength={10}
                      />
                    </View>
                  </View>
                </>
              )}

              <View style={styles.authFieldSpacing}>
                <Text style={[styles.authFieldLabel, { color: theme.textSecondary }]}>Email Address</Text>
                <View style={[styles.authInputBox, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}>
                  <Ionicons name="mail-outline" size={19} color={theme.textDim} style={{ marginRight: 10 }} />
                  <TextInput 
                    style={[styles.authTextInput, { color: theme.text }]}
                    placeholder="name@example.com"
                    placeholderTextColor={theme.textFaint}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    value={authEmail}
                    onChangeText={setAuthEmail}
                  />
                </View>
              </View>

              <View style={styles.authFieldSpacing}>
                <Text style={[styles.authFieldLabel, { color: theme.textSecondary }]}>Password</Text>
                <View style={[styles.authInputBox, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}>
                  <Ionicons name="lock-closed-outline" size={19} color={theme.textDim} style={{ marginRight: 10 }} />
                  <TextInput 
                    style={[styles.authTextInput, { color: theme.text }]}
                    placeholder="••••••••"
                    placeholderTextColor={theme.textFaint}
                    secureTextEntry
                    value={authPassword}
                    onChangeText={setAuthPassword}
                  />
                </View>
              </View>

              {authMode === 'signup' && (
                <View style={styles.authFieldSpacing}>
                  <Text style={[styles.authFieldLabel, { color: theme.textSecondary }]}>Confirm Password</Text>
                  <View style={[styles.authInputBox, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}>
                    {/* Replaced shield icon with lock icon as requested */}
                    <Ionicons name="lock-closed-outline" size={19} color={theme.textDim} style={{ marginRight: 10 }} />
                    <TextInput 
                      style={[styles.authTextInput, { color: theme.text }]}
                      placeholder="••••••••"
                      placeholderTextColor={theme.textFaint}
                      secureTextEntry
                      value={authConfirmPass}
                      onChangeText={setAuthConfirmPass}
                    />
                  </View>
                </View>
              )}

              {authMode === 'login' && (
                <TouchableOpacity onPress={() => setAuthMode('forgot')} style={{ alignSelf: 'flex-end', marginTop: 4, marginBottom: 16 }}>
                  <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '700' }}>Forgot password?</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.primaryActionButton, { opacity: authBusy ? 0.6 : 1 }]}
                onPress={handleEmailAuth}
                disabled={authBusy}
              >
                <Text style={styles.primaryActionButtonText}>
                  {authBusy ? 'Please wait…' : authMode === 'signup' ? 'Create Account' : 'Sign In'}
                </Text>
                <Ionicons name="arrow-forward" size={18} color="#FFF" style={{ marginLeft: 6 }} />
              </TouchableOpacity>

              <View style={styles.authDividerRow}>
                <View style={[styles.authDividerBar, { backgroundColor: theme.border }]} />
                <Text style={[styles.authDividerText, { color: theme.textMuted }]}>or continue with</Text>
                <View style={[styles.authDividerBar, { backgroundColor: theme.border }]} />
              </View>

              <View style={styles.authSocialRow}>
                <TouchableOpacity 
                  style={[styles.authSocialPill, styles.authGooglePill, { opacity: authBusy ? 0.6 : 1 }]}
                  onPress={handleGoogleAuth}
                  disabled={authBusy}
                >
                  <Image source={require('./assets/google-g.png')} style={styles.authSocialIcon} />
                  <Text style={[styles.authSocialPillText, { color: '#3C4043' }]}>
                    {authBusy ? 'Connecting to Google…' : 'Continue with Google'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={[styles.authSocialPill, styles.authApplePill]}
                  onPress={() => Alert.alert('Apple sign-in unavailable', 'Apple OAuth is not configured yet.')}
                >
                  <Ionicons name="logo-apple" size={20} color="#FFFFFF" style={styles.authSocialIcon} />
                  <Text style={[styles.authSocialPillText, { color: '#FFFFFF' }]}>Continue with Apple</Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity 
              style={{ alignItems: 'center', marginTop: 24 }}
              onPress={() => setIsTermsModalOpen(true)}
            >
              <Text style={{ color: theme.textMuted, fontSize: 12, textAlign: 'center', lineHeight: 18 }}>
                By signing in you agree to our <Text style={{ color: theme.primary, fontWeight: '700' }}>Terms of Service</Text> & <Text style={{ color: theme.primary, fontWeight: '700' }}>Escrow Policy</Text>
              </Text>
            </TouchableOpacity>

            {/* FORGOT PASSWORD MODAL */}
            <Modal visible={authMode === 'forgot'} transparent animationType="fade">
              <View style={styles.modalBackdrop}>
                <View style={[styles.modalBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <Text style={[styles.modalTitle, { color: theme.text }]}>Reset Password</Text>
                  <Text style={[styles.modalDesc, { color: theme.textDim }]}>
                    Enter your registered email address and we will send you a password recovery link.
                  </Text>
                  <TextInput 
                    style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                    placeholder="name@example.com"
                    placeholderTextColor={theme.textFaint}
                    value={authEmail}
                    onChangeText={setAuthEmail}
                    autoCapitalize="none"
                  />
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                    <TouchableOpacity 
                      style={[styles.primaryActionButton, { flex: 1, backgroundColor: theme.surfaceSubtle }]}
                      onPress={() => setAuthMode('login')}
                    >
                      <Text style={{ color: theme.text, fontWeight: '700' }}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity 
                      style={[styles.primaryActionButton, { flex: 1 }]}
                      onPress={async () => {
                        if (!isValidEmail(authEmail)) {
                          Alert.alert('Invalid Email', friendlyError({ code: 'auth/invalid-email' }));
                          return;
                        }
                        try {
                          await sendPasswordResetEmail(getAuth(), authEmail.trim());
                          Alert.alert('Recovery Sent', 'Check your inbox for password reset instructions.');
                          setAuthMode('login');
                        } catch (error) {
                          Alert.alert('Reset Failed', friendlyError(error));
                        }
                      }}
                    >
                      <Text style={styles.primaryActionButtonText}>Send Link</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ============================================================================
  // MAIN APP NAVIGATION & SCREENS
  // ============================================================================
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      {/* ==================================================================== */}
      {/* SCREEN: MY LISTS (HOME)                                              */}
      {/* ==================================================================== */}
      {currentScreen === 'home' && (
        <View style={{ flex: 1 }}>
          <View style={styles.topBar}>
            <View>
              <Text style={[styles.brandText, { color: theme.text }]}>Wishora</Text>
              <Text style={{ color: theme.accentGreen, fontSize: 11, fontWeight: '700' }}>
                PROTECTED ESCROW REGISTRY
              </Text>
            </View>

            <TouchableOpacity 
              style={[styles.topBarPostButton, { backgroundColor: theme.primary }]} 
              onPress={() => setCurrentScreen('create')}
            >
              <Ionicons name="add" size={20} color="#FFF" />
              <Text style={styles.topBarPostButtonText}>Post Wish</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={[styles.scrollArea, { marginBottom: 84 }]}
            contentContainerStyle={{ paddingBottom: 120 }}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.heroSection}>
              <Text style={[styles.heroTitle, { color: theme.text }]}>Celebrate your milestones,</Text>
              <Text style={[styles.heroSub, { color: theme.textDim }]}>
                Create universal registries. Friends sponsor or reserve items with automated delivery escrow.
              </Text>
            </View>

            {/* GLOBAL COMMUNITY FEED BANNER */}
            <TouchableOpacity 
              style={[styles.globalFeedBanner, { backgroundColor: theme.primarySubtle, borderColor: theme.border }]}
              onPress={() => setCurrentScreen('feed')}
            >
              <View style={[styles.globalFeedBannerIcon, { backgroundColor: theme.primary }]}>
                <Ionicons name="globe" size={24} color="#FFF" />
              </View>
              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={{ color: theme.text, fontSize: 15, fontWeight: '800' }}>Explore Global Community</Text>
                <Text style={{ color: theme.textDim, fontSize: 12, marginTop: 2 }}>
                  Discover active public registries, student grants & community item giveaways!
                </Text>
              </View>
              <Ionicons name="arrow-forward-circle" size={24} color={theme.primary} />
            </TouchableOpacity>

            <View style={{ paddingHorizontal: 20 }}>
              <Text style={styles.sectionLabel}>My Active Registries ({myLists.length})</Text>

              {firestoreError ? (
                <Text style={{ color: '#DC2626', marginBottom: 12 }}>{firestoreError}</Text>
              ) : null}
              {myLists.length === 0 ? (
                <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, padding: 18, marginBottom: 14 }]}>
                  <Text style={{ color: theme.text, fontSize: 15, fontWeight: '700' }}>No wishlists yet</Text>
                  <Text style={{ color: theme.textDim, fontSize: 13, marginTop: 4 }}>
                    Create a wish to start your first registry.
                  </Text>
                  <TouchableOpacity
                    style={[styles.primaryActionButton, { marginTop: 12 }]}
                    onPress={() => setCurrentScreen('create')}
                  >
                    <Text style={styles.primaryActionButtonText}>Create a wish</Text>
                  </TouchableOpacity>
                </View>
              ) : myLists.map(list => (
                <TouchableOpacity 
                  key={list.id} 
                  style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 14 }]}
                  onPress={() => {
                    setSelectedListId(list.id);
                    setCurrentScreen('detail');
                  }}
                >
                  <View style={styles.cardHeaderRow}>
                    <View style={[styles.tagBadge, { backgroundColor: theme.primarySubtle, borderColor: theme.border }]}>
                      <Text style={[styles.tagText, { color: theme.primary }]}>{list.tag}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <TouchableOpacity 
                        style={[styles.circularShareButton, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                        onPress={() => handleShareItem({ id: list.postId || list.id, title: list.title, isOffer: false })}
                      >
                        <Ionicons name="share-social-outline" size={17} color={theme.text} />
                      </TouchableOpacity>
                    </View>
                  </View>

                  <Text style={[styles.cardTitle, { color: theme.text }]}>{list.title}</Text>
                  <Text style={[styles.cardSubtitle, { color: theme.textDim }]}>{list.subtitle}</Text>

                  <View style={[styles.progressBarBg, { backgroundColor: theme.surfaceSubtle }]}>
                    <View style={[styles.progressBarFill, { width: `${list.progress * 100}%`, backgroundColor: theme.accentGreen }]} />
                  </View>

                  <View style={styles.metaRow}>
                    <Text style={[styles.metaText, { color: theme.textDim }]}>
                      <Text style={[styles.metaBold, { color: theme.text }]}>{list.wishes}</Text> wishes
                    </Text>
                    <Text style={[styles.metaText, { color: theme.textDim }]}>
                      <Text style={[styles.metaBold, { color: theme.primary }]}>{list.reserved}</Text> reserved
                    </Text>
                    <Text style={[styles.metaText, { color: theme.textDim }]}>
                      <Text style={[styles.metaBold, { color: theme.accentGreen }]}>{list.bought}</Text> bought
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>
      )}

      {/* ==================================================================== */}
      {/* SCREEN: GLOBAL FEED (WISHES & COMMUNITY OFFERS)                      */}
      {/* ==================================================================== */}
      {currentScreen === 'feed' && (
        <View style={{ flex: 1 }}>
          <View style={styles.topBar}>
            <View>
              <Text style={[styles.brandText, { color: theme.text }]}>Global Feed</Text>
              <Text style={{ color: theme.accentGreen, fontSize: 11, fontWeight: '700' }}>
                LIVE COMMUNITY REGISTRY & GIVEAWAYS
              </Text>
            </View>

            <TouchableOpacity 
              style={[styles.topBarPostButton, { backgroundColor: theme.primary }]} 
              onPress={() => setCurrentScreen('create')}
            >
              <Ionicons name="add" size={20} color="#FFF" />
              <Text style={styles.topBarPostButtonText}>Post</Text>
            </TouchableOpacity>
          </View>

          {/* CATEGORY FILTER BAR WITH PROPER PADDING & NO SCROLL INDICATOR */}
          <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12 }}>
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false} 
              contentContainerStyle={{ paddingRight: 20 }}
            >
              {['All', 'Wishes', 'Community Offers', 'Education', 'Gadgets', 'Wedding', 'Community'].map((cat, i) => (
                <TouchableOpacity 
                  key={i} 
                  style={[
                    styles.categoryFilterChip, 
                    feedCategoryFilter === cat && styles.categoryFilterChipActive,
                    { borderColor: feedCategoryFilter === cat ? theme.primary : theme.border }
                  ]}
                  onPress={() => setFeedCategoryFilter(cat)}
                >
                  <Text style={[
                    styles.categoryFilterChipText, 
                    { color: feedCategoryFilter === cat ? '#FFF' : theme.textDim, fontWeight: feedCategoryFilter === cat ? '800' : '600' }
                  ]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* FEED LIST WITH PROPER TOP CLEARANCE SO CARDS ARE NOT BURIED */}
          <ScrollView 
            style={styles.scrollArea} 
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 120 }}
            showsVerticalScrollIndicator={false}
          >
            {firestoreError ? (
              <Text style={{ color: '#DC2626', marginBottom: 12 }}>{firestoreError}</Text>
            ) : null}
            {filteredGlobalWishes.length === 0 ? (
              <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, padding: 18, marginTop: 8 }]}>
                <Text style={{ color: theme.text, fontSize: 15, fontWeight: '700' }}>
                  {globalWishes.length ? 'No posts match this filter' : 'No community posts yet'}
                </Text>
                <Text style={{ color: theme.textDim, fontSize: 13, marginTop: 4 }}>
                  {globalWishes.length
                    ? 'Choose another category to see more posts.'
                    : 'Be the first to share a wish or offer help with an item.'}
                </Text>
                <TouchableOpacity
                  style={[styles.primaryActionButton, { marginTop: 12 }]}
                  onPress={() => {
                    if (globalWishes.length) setFeedCategoryFilter('All');
                    else setCurrentScreen('create');
                  }}
                >
                  <Text style={styles.primaryActionButtonText}>
                    {globalWishes.length ? 'Show all posts' : 'Create a post'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : filteredGlobalWishes.map(item => {
              const isOffer = item.isOffer;

              if (isOffer) {
                // ==============================================================
                // COMMUNITY OFFER CARD (NO PROGRESS BAR, NO TARGET, CLAIM BUTTON)
                // ==============================================================
                return (
                  <View 
                    key={item.id} 
                    style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 16 }]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
                      <View style={[styles.seekerAvatarCircle, { backgroundColor: '#10B981' }]}>
                        <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>{item.seekerAvatar}</Text>
                      </View>
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={{ color: theme.text, fontSize: 14, fontWeight: '700' }}>{item.seekerName}</Text>
                          {item.verified && (
                            <Ionicons name="shield-checkmark" size={14} color={theme.accentGreen} />
                          )}
                        </View>
                        <Text style={{ color: theme.textFaint, fontSize: 11 }}>{item.location} · {item.category}</Text>
                      </View>
                      <View style={[styles.urgentBadge, { backgroundColor: '#ECFDF5', borderColor: '#10B981' }]}>
                        <Text style={[styles.urgentBadgeText, { color: '#059669' }]}>🤝 Giveaway</Text>
                      </View>
                    </View>

                    {item.imageUrl && (
                      <View style={styles.offerImageContainer}>
                        <Image source={{ uri: item.imageUrl }} style={styles.offerImageThumbnail} resizeMode="cover" />
                        <View style={styles.deliveryBadgeOverlay}>
                          <Ionicons name="car-outline" size={13} color="#FFF" style={{ marginRight: 4 }} />
                          <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>
                            Delivery Fee: {formatMoney(item.deliveryFee || 3500)} (Escrow)
                          </Text>
                        </View>
                      </View>
                    )}

                    <Text style={[styles.cardTitle, { color: theme.text, fontSize: 17, marginTop: 8 }]}>{item.title}</Text>
                    <Text style={[styles.cardSubtitle, { color: theme.textDim, fontSize: 13, lineHeight: 18, marginVertical: 6 }]}>
                      {item.description}
                    </Text>

                    <View style={styles.escrowNoticeRow}>
                      <Ionicons name="shield-checkmark-outline" size={15} color={theme.accentGreen} style={{ marginRight: 6 }} />
                      <Text style={{ color: theme.textDim, fontSize: 11, flex: 1 }}>
                        Recipient covers flat dispatch fee into escrow. Funds released to courier only upon OTP receipt confirmation.
                      </Text>
                    </View>

                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                      <TouchableOpacity 
                        style={[
                          styles.primaryActionButton, 
                          { flex: 1, marginTop: 0, backgroundColor: item.hasClaim ? '#94A3B8' : '#059669', paddingVertical: 12 }
                        ]}
                        disabled={item.hasClaim}
                        onPress={() => {
                          setClaimRecipientAddress(deliveryAddress);
                          setSelectedOfferForClaim(item);
                        }}
                      >
                        <Ionicons name={item.hasClaim ? "checkmark-done-circle" : "gift-outline"} size={17} color="#FFF" style={{ marginRight: 6 }} />
                        <Text style={styles.primaryActionButtonText}>
                          {item.hasClaim ? `Claim ${item.status || 'Claimed'}` : 'Claim Item / Accept Offer'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity 
                        style={[styles.circularShareButton, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                        onPress={() => handleShareItem(item)}
                      >
                        <Ionicons name="share-social-outline" size={18} color={theme.text} />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              }

              // ==============================================================
              // STANDARD WISH CARD (WITH PROGRESS BAR & SPONSOR CTA)
              // ==============================================================
              const pct = Math.min(Math.round((item.fundedAmount / item.targetAmount) * 100), 100);
              return (
                <View 
                  key={item.id} 
                  style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 16 }]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
                    <View style={[styles.seekerAvatarCircle, { backgroundColor: theme.primary }]}>
                      <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>{item.seekerAvatar}</Text>
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={{ color: theme.text, fontSize: 14, fontWeight: '700' }}>{item.seekerName}</Text>
                        {item.verified && (
                          <Ionicons name="shield-checkmark" size={14} color={theme.accentGreen} />
                        )}
                      </View>
                      <Text style={{ color: theme.textFaint, fontSize: 11 }}>{item.location} · {item.category}</Text>
                    </View>
                    {item.urgent && (
                      <View style={[styles.urgentBadge, { backgroundColor: '#FEE2E2', borderColor: '#EF4444' }]}>
                        <Text style={[styles.urgentBadgeText, { color: '#DC2626' }]}>⚡ Priority</Text>
                      </View>
                    )}
                  </View>

                  <Text style={[styles.cardTitle, { color: theme.text, fontSize: 17 }]}>{item.title}</Text>
                  <Text style={[styles.cardSubtitle, { color: theme.textDim, fontSize: 13, lineHeight: 18, marginVertical: 6 }]}>
                    {item.description}
                  </Text>

                  {item.merchantUrl && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                      <Ionicons name="link-outline" size={14} color={theme.primary} style={{ marginRight: 4 }} />
                      <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
                        Verified Item Link: {item.merchantUrl}
                      </Text>
                    </View>
                  )}

                  {/* Funding Progress Bar */}
                  <View style={[styles.progressBarBg, { backgroundColor: theme.surfaceSubtle, height: 7, marginVertical: 8 }]}>
                    <View style={[styles.progressBarFill, { width: `${pct}%`, backgroundColor: theme.accentGreen }]} />
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                    <Text style={{ color: theme.text, fontSize: 13, fontWeight: '700' }}>
                      {formatMoney(item.fundedAmount)} <Text style={{ color: theme.textFaint, fontWeight: '400' }}>of {formatMoney(item.targetAmount)}</Text>
                    </Text>
                    <Text style={{ color: theme.accentGreen, fontSize: 13, fontWeight: '800' }}>{pct}% Funded</Text>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                    <TouchableOpacity 
                      style={[styles.primaryActionButton, { flex: 1, marginTop: 0, paddingVertical: 12 }]}
                      onPress={() => Alert.alert(
                        'Wishora Escrow Checkout',
                        `Sponsoring ${item.seekerName}'s wish "${item.title}".\n\n🛡️ Escrow Guarantee: Funds are deposited directly to Paystack escrow. Upon full funding, settlement is disbursed exclusively to the verified merchant or university portal.`
                      )}
                    >
                      <Ionicons name="heart" size={16} color="#FFF" style={{ marginRight: 6 }} />
                      <Text style={styles.primaryActionButtonText}>Sponsor Wish</Text>
                    </TouchableOpacity>

                    <TouchableOpacity 
                      style={[styles.circularShareButton, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                      onPress={() => handleShareItem(item)}
                    >
                      <Ionicons name="share-social-outline" size={18} color={theme.text} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* ==================================================================== */}
      {/* SCREEN: WISHORA WALLET (ESCROW RING-FENCED, NO ADD MONEY)            */}
      {/* ==================================================================== */}
      {currentScreen === 'money_box' && (
        <View style={{ flex: 1, paddingHorizontal: 20 }}>
          <View style={styles.internalHeader}>
            <TouchableOpacity style={styles.backButton} onPress={() => setCurrentScreen('profile')}>
              <Ionicons name="arrow-back" size={20} color={theme.textDim} />
              <Text style={[styles.backButtonText, { color: theme.textDim }]}>Profile</Text>
            </TouchableOpacity>
            {/* Header renamed to Wishora Wallet */}
            <Text style={[styles.internalHeaderTitle, { color: theme.text }]}>Wishora Wallet</Text>
            <View style={{ width: 45 }} />
          </View>

          <ScrollView style={[styles.scrollArea, { marginBottom: 84 }]} showsVerticalScrollIndicator={false}>
            <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, paddingVertical: 24, alignItems: 'center', marginBottom: 16 }]}>
              <View style={[styles.tagBadge, { backgroundColor: theme.primarySubtle, borderColor: theme.border, marginBottom: 8, flexDirection: 'row', alignItems: 'center' }]}>
                <Ionicons name="shield-checkmark" size={14} color={theme.primary} style={{ marginRight: 4 }} />
                <Text style={[styles.tagText, { color: theme.primary }]}>Escrow Protected Balance</Text>
              </View>
              <Text style={{ fontSize: 32, fontWeight: '900', color: theme.text, marginVertical: 4 }}>
                {formatMoney(walletBalance)}
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 12, textAlign: 'center', paddingHorizontal: 16, marginTop: 4, lineHeight: 18 }}>
                Funds are ring-fenced in Paystack escrow. Direct unverified withdrawals are prohibited to ensure 100% item delivery fulfillment.
              </Text>

              {/* + ADD MONEY REMOVED COMPLETELY; ACCOUNT NUMBER BUTTON STRETCHED */}
              <View style={{ width: '100%', marginTop: 18 }}>
                <TouchableOpacity 
                  style={[styles.primaryActionButton, { marginTop: 0, width: '100%', paddingVertical: 13, backgroundColor: theme.surfaceSubtle, borderWidth: 1, borderColor: theme.border }]}
                  onPress={() => setIsVirtualAccountModalOpen(true)}
                >
                  <Ionicons name="card-outline" size={18} color={theme.text} style={{ marginRight: 6 }} />
                  <Text style={{ color: theme.text, fontSize: 14, fontWeight: '800' }}>Escrow Account</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.escrowNoticeRow}>
              <Ionicons name="information-circle-outline" size={16} color={theme.primary} style={{ marginRight: 8 }} />
              <Text style={{ color: theme.textDim, fontSize: 12, flex: 1, lineHeight: 18 }}>
                Wishes reach full funding faster when shared! Post your wish link across WhatsApp, X, and Instagram.
              </Text>
            </View>

            <Text style={styles.sectionLabel}>Escrow Ledger History</Text>

            {walletTransactions.map(tx => {
              const isCredit = tx.type === 'credit';
              return (
                <View 
                  key={tx.id} 
                  style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, padding: 16, marginBottom: 10 }]}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={[styles.tagBadge, { backgroundColor: isCredit ? '#ECFDF5' : '#FEF2F2', borderColor: isCredit ? '#10B981' : '#EF4444' }]}>
                        <Text style={[styles.tagText, { color: isCredit ? '#059669' : '#DC2626' }]}>
                          {isCredit ? '↗ Escrow Sponsorship' : '↙ Verified Fulfillment'}
                        </Text>
                      </View>
                      <Text style={{ color: theme.textFaint, fontSize: 11 }}>{tx.date}</Text>
                    </View>
                  </View>

                  <Text style={{ fontSize: 17, fontWeight: '900', color: theme.text, marginTop: 8 }}>
                    {isCredit ? '+' : '-'}{formatMoney(tx.amount)}
                  </Text>
                  <Text style={{ color: theme.textDim, fontSize: 12, marginTop: 4 }}>{tx.description}</Text>
                  <Text style={{ color: theme.textFaint, fontSize: 10, marginTop: 6 }}>Ledger Balance After: {formatMoney(tx.balanceAfter)}</Text>
                </View>
              );
            })}

            <TouchableOpacity 
              style={{ alignItems: 'center', marginVertical: 14 }} 
              onPress={() => Alert.alert('History', 'Loaded all verified escrow settlements.')}
            >
              <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '700' }}>View older escrow transactions</Text>
            </TouchableOpacity>
          </ScrollView>

          {/* VIRTUAL ACCOUNT MODAL */}
          <Modal visible={isVirtualAccountModalOpen} transparent animationType="slide">
            <View style={styles.modalBackdrop}>
              <View style={[styles.modalBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <Text style={[styles.modalTitle, { color: theme.text }]}>Dedicated Escrow Account</Text>
                  <TouchableOpacity onPress={() => setIsVirtualAccountModalOpen(false)}>
                    <Ionicons name="close" size={22} color={theme.textDim} />
                  </TouchableOpacity>
                </View>

                <Text style={[styles.modalDesc, { color: theme.textDim }]}>
                  Friends and well-wishers can sponsor your active registries directly via bank transfer into this Paystack-managed escrow account.
                </Text>

                <View style={[styles.cardSurface, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border, marginVertical: 12, padding: 14 }]}>
                  <Text style={{ color: theme.textFaint, fontSize: 11, fontWeight: '700' }}>BANK NAME</Text>
                  <Text style={{ color: theme.text, fontSize: 16, fontWeight: '800', marginTop: 2 }}>Paystack-Titan / Wema</Text>

                  <Text style={{ color: theme.textFaint, fontSize: 11, fontWeight: '700', marginTop: 10 }}>VIRTUAL ACCOUNT NUMBER</Text>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                    <Text style={{ color: theme.primary, fontSize: 20, fontWeight: '900', letterSpacing: 1 }}>9850105489</Text>
                    <TouchableOpacity 
                      style={[styles.circularShareButton, { width: 34, height: 34, backgroundColor: theme.card, borderColor: theme.border }]}
                      onPress={() => Alert.alert('Copied!', 'Account number 9850105489 copied to clipboard.')}
                    >
                      <Ionicons name="copy-outline" size={16} color={theme.primary} />
                    </TouchableOpacity>
                  </View>

                  <Text style={{ color: theme.textFaint, fontSize: 11, fontWeight: '700', marginTop: 10 }}>BENEFICIARY</Text>
                  <Text style={{ color: theme.text, fontSize: 14, fontWeight: '700', marginTop: 2 }}>Wishora Escrow / Kehinde Falore</Text>
                </View>

                <TouchableOpacity 
                  style={styles.primaryActionButton} 
                  onPress={() => setIsVirtualAccountModalOpen(false)}
                >
                  <Text style={styles.primaryActionButtonText}>Done</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
        </View>
      )}

      {/* ==================================================================== */}
      {/* SCREEN: POST WISH OR COMMUNITY OFFER                                 */}
      {/* ==================================================================== */}
      {currentScreen === 'create' && (
        <View style={{ flex: 1, paddingHorizontal: 20 }}>
          <View style={styles.internalHeader}>
            <TouchableOpacity style={styles.backButton} onPress={() => setCurrentScreen('feed')}>
              <Ionicons name="arrow-back" size={20} color={theme.textDim} />
              <Text style={[styles.backButtonText, { color: theme.textDim }]}>Back</Text>
            </TouchableOpacity>
            <Text style={[styles.internalHeaderTitle, { color: theme.text }]}>Post Wish or Offer</Text>
            <View style={{ width: 45 }} />
          </View>

          <ScrollView style={[styles.scrollArea, { marginBottom: 84 }]} showsVerticalScrollIndicator={false}>
            {/* Pill Switcher */}
            <View style={[styles.liquidSlidePillTrack, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border, marginBottom: 16 }]}>
              <TouchableOpacity 
                style={[styles.liquidSlidePillTab, postMode === 'wish' && styles.liquidSlidePillActive]}
                onPress={() => setPostMode('wish')}
              >
                <Text style={[styles.liquidSlidePillText, postMode === 'wish' && styles.liquidSlidePillTextActive]}>
                  🎁 Post My Wish
                </Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.liquidSlidePillTab, postMode === 'help' && styles.liquidSlidePillActive]}
                onPress={() => setPostMode('help')}
              >
                <Text style={[styles.liquidSlidePillText, postMode === 'help' && styles.liquidSlidePillTextActive]}>
                  🤝 Offer Help
                </Text>
              </TouchableOpacity>
            </View>

            {/* TITLE INPUT */}
            <Text style={[styles.authFieldLabel, { color: theme.textSecondary }]}>
              {postMode === 'wish'
                ? (newCategory === 'More' ? 'What do you wish for?' : 'Wish / Registry Title')
                : (offerCategory === 'More' ? 'What are you offering?' : 'What item are you giving away?')}
            </Text>
            <TextInput 
              style={[styles.inputLarge, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]} 
              placeholder={
                postMode === 'wish'
                  ? (newCategory === 'More' ? 'Describe the item or experience you wish for' : 'e.g. MacBook Air M2 for Tech Bootcamp')
                  : (offerCategory === 'More' ? 'Describe what you would like to pass on' : 'e.g. Samsung 27-inch Curved Monitor (Like New)')
              } 
              placeholderTextColor={theme.textFaint}
              value={newTitle}
              onChangeText={setNewTitle}
            />

            {postMode === 'wish' && (
              <View style={[styles.escrowNoticeRow, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border, marginTop: 12 }]}>
                <Ionicons name="warning-outline" size={17} color="#DC2626" style={{ marginRight: 8 }} />
                <Text style={{ color: theme.textDim, fontSize: 11, flex: 1, lineHeight: 16 }}>
                  <Text style={{ fontWeight: '800', color: theme.text }}>Non-Cash Policy:</Text> Wishes must be for specific physical goods or verifiable merchant links. Direct cash solicitations and posting account numbers are blocked.
                </Text>
              </View>
            )}

            {/* DESCRIPTION */}
            <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 14 }]}>
              {postMode === 'wish' ? 'Why this milestone matters' : 'Item condition & giveaway details'}
            </Text>
            <TextInput 
              style={[styles.inputLarge, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text, height: 75, textAlignVertical: 'top', paddingTop: 12 }]} 
              placeholder={postMode === 'wish' ? "Tell friends and community why this matters..." : "Describe the item condition, specs, and pickup location..."} 
              placeholderTextColor={theme.textFaint}
              multiline
              value={newSubtitle}
              onChangeText={setNewSubtitle}
            />

            <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 14 }]}>Audience</Text>
            <View style={styles.visibilityContainer}>
              <TouchableOpacity
                style={[styles.visCard, { backgroundColor: theme.card, borderColor: selectedPostVisibility === 'private_circle' ? theme.primary : theme.border }]}
                onPress={() => setNewVisibility('private_circle')}
                accessibilityRole="button"
                accessibilityLabel="Share with Private Circle"
              >
                <Ionicons name="people-outline" size={20} color={selectedPostVisibility === 'private_circle' ? theme.primary : theme.textDim} />
                <Text style={[styles.visTitle, { color: theme.text }]}>Private Circle</Text>
                <Text style={[styles.visDesc, { color: theme.textFaint }]}>Friends & family only</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.visCard, { backgroundColor: theme.card, borderColor: selectedPostVisibility === 'public' ? theme.primary : theme.border }]}
                onPress={() => setNewVisibility('public')}
                accessibilityRole="button"
                accessibilityLabel="Share with the Global Community"
              >
                <Ionicons name="globe-outline" size={20} color={selectedPostVisibility === 'public' ? theme.primary : theme.textDim} />
                <Text style={[styles.visTitle, { color: theme.text }]}>Global Community</Text>
                <Text style={[styles.visDesc, { color: theme.textFaint }]}>Featured in Global Feed</Text>
              </TouchableOpacity>
            </View>
            {settingsPrivateCircle ? (
              <Text style={{ color: theme.textFaint, fontSize: 11, marginTop: 6 }}>
                Strict Private Circle is enabled, so this post will remain private.
              </Text>
            ) : null}

            {/* WISH SPECIFIC FIELDS */}
            {postMode === 'wish' && (
              <>
                <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 14 }]}>
                  Merchant / Store Item Link <Text style={{ color: theme.textFaint, fontWeight: '400' }}>(Required for Escrow Purchase)</Text>
                </Text>
                <TextInput 
                  style={[styles.inputLarge, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]} 
                  placeholder="e.g. https://jumia.com.ng/item or https://amazon.com/item" 
                  placeholderTextColor={theme.textFaint}
                  autoCapitalize="none"
                  value={newMerchantUrl}
                  onChangeText={(value) => {
                    setNewMerchantUrl(value);
                    setComposerFeedback(null);
                  }}
                  onBlur={() => {
                    const normalized = normalizeMerchantUrl(newMerchantUrl);
                    if (normalized) setNewMerchantUrl(normalized);
                  }}
                />
                {newMerchantUrl.trim() && !/^https?:\/\//i.test(newMerchantUrl.trim()) ? (
                  <Text style={{ color: theme.textFaint, fontSize: 11, marginTop: 4 }}>
                    https:// will be added automatically when you publish.
                  </Text>
                ) : null}

                <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 14 }]}>Target Amount (Naira)</Text>
                <TextInput 
                  style={[styles.inputLarge, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]} 
                  placeholder="e.g. 350,000" 
                  placeholderTextColor={theme.textFaint}
                  keyboardType="numeric"
                  value={newAmount}
                  onChangeText={setNewAmount}
                />

                <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 14 }]}>Category</Text>
                <View style={styles.chipCloud}>
                  {CATEGORY_OPTIONS.map(cat => (
                    <TouchableOpacity 
                      key={cat} 
                      style={[styles.chip, { backgroundColor: newCategory === cat ? theme.primarySubtle : theme.surfaceSubtle, borderColor: newCategory === cat ? theme.primary : theme.border }]}
                      onPress={() => {
                        setNewCategory(cat);
                        setComposerFeedback(null);
                      }}
                    >
                      <Text style={[styles.chipText, { color: newCategory === cat ? theme.primary : theme.textDim }]}>{cat}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {newCategory === 'More' ? (
                  <TextInput
                    style={[styles.inputLarge, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text, marginTop: 8 }]}
                    placeholder="Type a custom category or specific want"
                    placeholderTextColor={theme.textFaint}
                    value={customWishCategory}
                    onChangeText={(value) => {
                      setCustomWishCategory(value);
                      setComposerFeedback(null);
                    }}
                  />
                ) : null}
              </>
            )}

            {/* COMMUNITY OFFER SPECIFIC FIELDS */}
            {postMode === 'help' && (
              <>
                {/* IMAGE PICKER */}
                <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 14 }]}>
                  Item Photo <Text style={{ color: theme.textFaint, fontWeight: '400' }}>(Attach physical item picture)</Text>
                </Text>

                {offerImage ? (
                  <View style={{ marginBottom: 12, alignItems: 'center' }}>
                    <Image source={{ uri: offerImage }} style={styles.offerImagePickedPreview} />
                    <TouchableOpacity 
                      style={[styles.removeImagePill, { backgroundColor: '#FEE2E2', borderColor: '#EF4444' }]}
                      onPress={() => setOfferImage(null)}
                    >
                      <Ionicons name="trash-outline" size={14} color="#DC2626" />
                      <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '700', marginLeft: 4 }}>Remove Photo</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity 
                    style={[styles.imagePickerDashedBox, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                    onPress={handlePickOfferImage}
                  >
                    <Ionicons name="camera-outline" size={28} color={theme.primary} />
                    <Text style={{ color: theme.primary, fontSize: 14, fontWeight: '700', marginTop: 6 }}>
                      Attach Item Photo from Gallery
                    </Text>
                    <Text style={{ color: theme.textFaint, fontSize: 11, marginTop: 2 }}>
                      JPG or PNG of the physical gift
                    </Text>
                  </TouchableOpacity>
                )}

                {/* OFFER CATEGORY */}
                <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 14 }]}>Item Category</Text>
                <View style={styles.chipCloud}>
                  {CATEGORY_OPTIONS.map(cat => (
                    <TouchableOpacity 
                      key={cat} 
                      style={[styles.chip, { backgroundColor: offerCategory === cat ? theme.primarySubtle : theme.surfaceSubtle, borderColor: offerCategory === cat ? theme.primary : theme.border }]}
                      onPress={() => {
                        setOfferCategory(cat);
                        setComposerFeedback(null);
                      }}
                    >
                      <Text style={[styles.chipText, { color: offerCategory === cat ? theme.primary : theme.textDim }]}>{cat}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {offerCategory === 'More' ? (
                  <TextInput
                    style={[styles.inputLarge, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text, marginTop: 8 }]}
                    placeholder="Type a custom category or specific want"
                    placeholderTextColor={theme.textFaint}
                    value={customOfferCategory}
                    onChangeText={(value) => {
                      setCustomOfferCategory(value);
                      setComposerFeedback(null);
                    }}
                  />
                ) : null}

                <Text style={{ color: theme.textFaint, fontSize: 11, marginTop: 4 }}>
                  The person claiming will pay the courier fee into Wishora to schedule delivery. Our Escrow will handle the collection and shipping.
                </Text>
              </>
            )}

            {composerFeedback ? (
              <View
                accessibilityRole="alert"
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  padding: 12,
                  marginTop: 16,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: '#DC2626',
                  backgroundColor: '#FEF2F2'
                }}
              >
                <Ionicons name="alert-circle-outline" size={18} color="#B91C1C" style={{ marginRight: 8, marginTop: 1 }} />
                <Text style={{ flex: 1, color: '#991B1B', fontSize: 13, lineHeight: 18 }}>
                  {composerFeedback.message}
                </Text>
              </View>
            ) : null}

            <TouchableOpacity style={[styles.primaryActionButton, { marginTop: 20 }]} onPress={handleCreatePost}>
              <Text style={styles.primaryActionButtonText}>Publish</Text>
              <Ionicons name="checkmark-circle-outline" size={20} color="#FFF" style={{ marginLeft: 8 }} />
            </TouchableOpacity>
          </ScrollView>
        </View>
      )}

      {/* ==================================================================== */}
      {/* SCREEN: DETAIL VIEW (LIST ITEMS)                                     */}
      {/* ==================================================================== */}
      {currentScreen === 'detail' && activeList && (
        <View style={{ flex: 1, paddingHorizontal: 20 }}>
          <View style={styles.internalHeader}>
            <TouchableOpacity style={styles.backButton} onPress={() => setCurrentScreen('home')}>
              <Ionicons name="arrow-back" size={20} color={theme.textDim} />
              <Text style={[styles.backButtonText, { color: theme.textDim }]}>Back</Text>
            </TouchableOpacity>
            <Text style={[styles.internalHeaderTitle, { color: theme.text }]} numberOfLines={1}>{activeList.title}</Text>
            <TouchableOpacity 
              style={[styles.circularShareButton, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
              onPress={() => handleShareItem({ id: activeList.postId || activeList.id, title: activeList.title, isOffer: false })}
            >
              <Ionicons name="share-social-outline" size={18} color={theme.text} />
            </TouchableOpacity>
          </View>

          <ScrollView style={[styles.scrollArea, { marginBottom: 84 }]} showsVerticalScrollIndicator={false}>
            <View style={styles.detailHero}>
              <View style={[styles.tagBadge, { backgroundColor: theme.primarySubtle, borderColor: theme.border, alignSelf: 'flex-start' }]}>
                <Text style={[styles.tagText, { color: theme.primary }]}>{activeList.tag}</Text>
              </View>
              <Text style={[styles.detailMainTitle, { color: theme.text }]}>{activeList.title}</Text>
              <Text style={[styles.cardSubtitle, { color: theme.textDim }]}>{activeList.subtitle}</Text>

              <View style={[styles.detailStatsBlock, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={styles.statNode}>
                  <Text style={[styles.statVal, { color: theme.text }]}>{activeItems.length}</Text>
                  <Text style={[styles.statLbl, { color: theme.textFaint }]}>Total Items</Text>
                </View>
                <View style={styles.statNode}>
                  <Text style={[styles.statVal, { color: theme.primary }]}>
                    {activeItems.filter(i => i.status === 'Reserved').length}
                  </Text>
                  <Text style={[styles.statLbl, { color: theme.textFaint }]}>Reserved</Text>
                </View>
                <View style={styles.statNode}>
                  <Text style={[styles.statVal, { color: theme.accentGreen }]}>
                    {activeItems.filter(i => i.status === 'Bought').length}
                  </Text>
                  <Text style={[styles.statLbl, { color: theme.textFaint }]}>Bought</Text>
                </View>
              </View>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, marginBottom: 12 }}>
              <Text style={styles.sectionLabel}>Wishlist Items</Text>
              {activeList.ownerId === authenticatedUser?.uid && (
                <TouchableOpacity 
                  style={[styles.outlinedPillButton, { borderColor: theme.primary }]} 
                  onPress={() => setIsAddItemModalOpen(true)}
                >
                  <Ionicons name="add" size={16} color={theme.primary} />
                  <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '700', marginLeft: 4 }}>Add Item</Text>
                </TouchableOpacity>
              )}
            </View>

            {activeItems.length === 0 ? (
              <Text style={{ color: theme.textDim, fontSize: 13, marginBottom: 12 }}>
                {activeList.ownerId === authenticatedUser?.uid
                  ? 'No items in this registry yet. Add an item to get started.'
                  : 'This registry does not have any items yet.'}
              </Text>
            ) : activeItems.map(item => (
              <View 
                key={item.id} 
                style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 10, padding: 14 }]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={[styles.itemEmojiBox, { backgroundColor: theme.surfaceSubtle }]}>
                    <Text style={{ fontSize: 24 }}>{item.emoji}</Text>
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[styles.itemName, { color: theme.text }]}>{item.name}</Text>
                    <Text style={[styles.itemStore, { color: theme.textDim }]}>{item.store}</Text>
                    <Text style={[styles.itemPrice, { color: theme.primary }]}>{formatMoney(item.price)}</Text>
                  </View>

                  {activeList.ownerId === authenticatedUser?.uid ? <TouchableOpacity 
                    style={[styles.statusIndicator, { backgroundColor: `${item.color}18`, borderColor: item.color }]}
                    onPress={() => toggleItemStatus(item.id)}
                  >
                    <Text style={[styles.statusText, { color: item.color }]}>{item.status}</Text>
                  </TouchableOpacity> : (
                    <View style={[styles.statusIndicator, { backgroundColor: `${item.color}18`, borderColor: item.color }]}>
                      <Text style={[styles.statusText, { color: item.color }]}>{item.status}</Text>
                    </View>
                  )}
                </View>
              </View>
            ))}

            {/* Microcopy to accelerate funding */}
            <View style={[styles.escrowNoticeRow, { marginTop: 14 }]}>
              <Ionicons name="logo-whatsapp" size={18} color="#25D366" style={{ marginRight: 8 }} />
              <Text style={{ color: theme.textDim, fontSize: 12, flex: 1, lineHeight: 18 }}>
                Share your wish link on WhatsApp or Instagram! Friends can reserve or sponsor directly on the web with zero sign-up required.
              </Text>
            </View>
          </ScrollView>

          {/* ADD ITEM MODAL */}
          <Modal visible={isAddItemModalOpen} transparent animationType="slide">
            <View style={styles.modalBackdrop}>
              <View style={[styles.modalBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <Text style={[styles.modalTitle, { color: theme.text }]}>Add Item to Registry</Text>
                  <TouchableOpacity onPress={() => setIsAddItemModalOpen(false)}>
                    <Ionicons name="close" size={22} color={theme.textDim} />
                  </TouchableOpacity>
                </View>

                <Text style={[styles.authFieldLabel, { color: theme.textSecondary }]}>Emoji Icon</Text>
                <TextInput 
                  style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: theme.border, width: 60, textAlign: 'center', fontSize: 20 }]}
                  value={newItemEmoji}
                  onChangeText={setNewItemEmoji}
                />

                <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 10 }]}>Item Name</Text>
                <TextInput 
                  style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                  placeholder="e.g. Sony Wireless Headphones"
                  placeholderTextColor={theme.textFaint}
                  value={newItemName}
                  onChangeText={setNewItemName}
                />

                <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 10 }]}>Store / Vendor</Text>
                <TextInput 
                  style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                  placeholder="e.g. Jumia, Amazon, Konga"
                  placeholderTextColor={theme.textFaint}
                  value={newItemStore}
                  onChangeText={setNewItemStore}
                />

                <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 10 }]}>Price (Naira)</Text>
                <TextInput 
                  style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                  placeholder="e.g. 85,000"
                  placeholderTextColor={theme.textFaint}
                  keyboardType="numeric"
                  value={newItemPrice}
                  onChangeText={setNewItemPrice}
                />

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                  <TouchableOpacity 
                    style={[styles.primaryActionButton, { flex: 1, backgroundColor: theme.surfaceSubtle }]}
                    onPress={() => setIsAddItemModalOpen(false)}
                  >
                    <Text style={{ color: theme.text, fontWeight: '700' }}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                    style={[styles.primaryActionButton, { flex: 1 }]}
                    onPress={handleAddItem}
                  >
                    <Text style={styles.primaryActionButtonText}>Add Item</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        </View>
      )}

      {/* ==================================================================== */}
      {/* SCREEN: DISCOVER                                                     */}
      {/* ==================================================================== */}
      {currentScreen === 'discover' && (
        <View style={{ flex: 1, paddingHorizontal: 20 }}>
          <View style={styles.internalHeader}>
            <Text style={[styles.brandText, { color: theme.text }]}>Discover</Text>
            <TouchableOpacity 
              style={[styles.circularShareButton, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
              onPress={() => Share.share({ message: 'Discover curated registries and verified escrow items on Wishora: https://wishora.ng' })}
            >
              <Ionicons name="share-social-outline" size={18} color={theme.text} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={[styles.scrollArea, { marginBottom: 84 }]}
            contentContainerStyle={{ paddingBottom: 120 }}
            showsVerticalScrollIndicator={false}
          >
            <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, padding: 18, marginBottom: 14 }]}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: theme.text }}>Trending Categories</Text>
              <Text style={{ color: theme.textDim, fontSize: 13, marginTop: 2, marginBottom: 12 }}>
                Explore popular Nigerian gift items with verified vendor pricing
              </Text>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {CATEGORY_OPTIONS.map((category) => (
                  <TouchableOpacity
                    key={category}
                    style={[styles.chip, {
                      backgroundColor: discoverCategory === category ? theme.primarySubtle : theme.surfaceSubtle,
                      borderColor: discoverCategory === category ? theme.primary : theme.border
                    }]}
                    onPress={() => setDiscoverCategory((current) => current === category ? '' : category)}
                    accessibilityRole="button"
                    accessibilityLabel={`Filter by ${category}`}
                  >
                    <Text style={{ color: discoverCategory === category ? theme.primary : theme.text, fontSize: 13, fontWeight: '600' }}>
                      {category}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {discoverCategory === 'More' ? (
                <TextInput
                  style={[styles.inputLarge, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border, color: theme.text, marginTop: 10 }]}
                  placeholder="Type a category or specific want"
                  placeholderTextColor={theme.textFaint}
                  value={discoverCustomCategory}
                  onChangeText={setDiscoverCustomCategory}
                />
              ) : null}
            </View>

            <Text style={styles.sectionLabel}>Featured Milestone Registries</Text>
            {firestoreError ? (
              <Text style={{ color: '#DC2626', marginBottom: 12 }}>{firestoreError}</Text>
            ) : null}
            {filteredDiscoverLists.length === 0 ? (
              <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, padding: 18, marginTop: 8 }]}>
                <Text style={{ color: theme.text, fontSize: 15, fontWeight: '700' }}>
                  {discoverLists.length === 0 ? 'No public registries yet' : 'No matching public registries'}
                </Text>
                <Text style={{ color: theme.textDim, fontSize: 13, marginTop: 4 }}>
                  {discoverLists.length === 0
                    ? 'Public registries will appear here when the community shares them.'
                    : 'Try another category or search term.'}
                </Text>
              </View>
            ) : filteredDiscoverLists.map(l => (
              <TouchableOpacity 
                key={l.id} 
                style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 12, padding: 14 }]}
                onPress={() => {
                  setSelectedListId(l.id);
                  setCurrentScreen('detail');
                }}
              >
                <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text }}>{l.title}</Text>
                <Text style={{ color: theme.textDim, fontSize: 12, marginTop: 2 }}>{l.subtitle}</Text>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
                  <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '700' }}>{l.tag}</Text>
                  <Text style={{ color: theme.accentGreen, fontSize: 12, fontWeight: '700' }}>{l.completion} Completed</Text>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* ==================================================================== */}
      {/* SCREEN: ACTIVITY / ALERTS                                            */}
      {/* ==================================================================== */}
      {currentScreen === 'alerts' && (
        <View style={{ flex: 1, paddingHorizontal: 20 }}>
          <View style={styles.internalHeader}>
            <Text style={[styles.brandText, { color: theme.text }]}>Activity & Alerts</Text>
            <TouchableOpacity onPress={handleMarkNotificationsRead}>
              <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '700' }}>Mark all read</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={[styles.scrollArea, { marginBottom: 84 }]}
            contentContainerStyle={{ paddingBottom: 120 }}
            showsVerticalScrollIndicator={false}
          >
            {firestoreError ? (
              <Text style={{ color: '#DC2626', marginBottom: 12 }}>{firestoreError}</Text>
            ) : null}
            {notifications.length === 0 ? (
              <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, padding: 18, marginTop: 8 }]}>
                <Text style={{ color: theme.text, fontSize: 15, fontWeight: '700' }}>No activity yet</Text>
                <Text style={{ color: theme.textDim, fontSize: 13, marginTop: 4 }}>
                  Updates about your wishes and community offers will appear here.
                </Text>
              </View>
            ) : notifications.map((activity) => {
              const style = {
                welcome: { icon: 'sparkles-outline', color: theme.primary },
                wish_created: { icon: 'gift-outline', color: theme.primary },
                offer_created: { icon: 'heart-outline', color: '#EC4899' },
                offer_claimed: { icon: 'checkmark-circle-outline', color: theme.accentGreen }
              }[activity.type] || { icon: 'notifications-outline', color: theme.primary };
              return (
              <View 
                key={activity.id} 
                style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: activity.read ? theme.border : theme.primary, padding: 14, marginBottom: 10 }]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={[styles.itemEmojiBox, { backgroundColor: `${style.color}15` }]}>
                    <Ionicons name={style.icon} size={20} color={style.color} />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: theme.text }}>{activity.title || 'Wishora activity'}</Text>
                    <Text style={{ fontSize: 12, color: theme.textDim, marginTop: 2, lineHeight: 17 }}>
                      {activity.message || activity.description || ''}
                    </Text>
                    <Text style={{ fontSize: 10, color: theme.textFaint, marginTop: 4 }}>
                      {formatActivityTime(activity.createdAt)}
                    </Text>
                  </View>
                </View>
              </View>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* ==================================================================== */}
      {/* SCREEN: PROFILE & SETTINGS                                           */}
      {/* ==================================================================== */}
      {currentScreen === 'profile' && (
        <View style={{ flex: 1, paddingHorizontal: 20 }}>
          <View style={styles.internalHeader}>
            <Text style={[styles.brandText, { color: theme.text }]}>Profile & Settings</Text>
            
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity 
                style={[styles.circularShareButton, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                onPress={() => setCurrentScreen('support_chat')}
              >
                <Ionicons name="chatbubbles-outline" size={18} color={theme.primary} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            style={[styles.scrollArea, { marginBottom: 84 }]}
            contentContainerStyle={{ paddingBottom: 120 }}
            showsVerticalScrollIndicator={false}
          >
            <View style={{ alignItems: 'center', marginVertical: 14 }}>
              <TouchableOpacity
                style={[styles.profileAvatarLarge, { backgroundColor: theme.card, borderColor: theme.border }]}
                onPress={handlePickProfileImage}
                accessibilityRole="button"
                accessibilityLabel="Add or change profile picture"
              >
                {currentUser.profileImage ? (
                  <Image source={{ uri: currentUser.profileImage }} style={styles.profileAvatarImage} />
                ) : (
                  <Text style={{ color: theme.text, fontSize: 26, fontWeight: '800' }}>{currentUser.avatar}</Text>
                )}
                <View style={styles.profileAvatarAddBadge}>
                  <Ionicons name="add" size={16} color="#FFFFFF" />
                </View>
              </TouchableOpacity>
              <Text style={[styles.profileName, { color: theme.text }]}>{currentUser.name}</Text>
              <Text style={[styles.profileHandle, { color: theme.textFaint }]}>
                {currentUser.handle}
              </Text>
              <Text style={[styles.profileHandle, { color: theme.textFaint, marginTop: 2 }]}>
                {currentUser.role}
              </Text>
              {currentUser.location ? (
                <Text style={[styles.profileHandle, { color: theme.textFaint, marginTop: 4 }]}>
                  {currentUser.location}
                </Text>
              ) : null}
              <TouchableOpacity
                style={[styles.outlinedPillButton, { borderColor: theme.border, marginTop: 12 }]}
                onPress={openEditProfile}
                accessibilityRole="button"
                accessibilityLabel="Edit profile name, handle, and location"
              >
                <Ionicons name="create-outline" size={16} color={theme.primary} />
                <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '700', marginLeft: 5 }}>Edit Profile</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.sectionLabel}>My Posts</Text>
            {userPosts.length === 0 ? (
              <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, padding: 14, marginBottom: 12 }]}>
                <Text style={{ color: theme.textDim, fontSize: 13 }}>Your wishes and offers will appear here with their review status.</Text>
              </View>
            ) : userPosts.map((post) => {
              const status = post.moderationStatus || 'pending';
              const statusColor = status === 'approved'
                ? theme.accentGreen
                : status === 'rejected' ? '#DC2626' : '#D97706';
              return (
                <View
                  key={post.id}
                  style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, padding: 14, marginBottom: 10 }]}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <Text style={{ flex: 1, color: theme.text, fontSize: 14, fontWeight: '700' }}>
                      {post.title || 'Untitled post'}
                    </Text>
                    <Text style={{ color: statusColor, fontSize: 11, fontWeight: '800', textTransform: 'capitalize' }}>
                      {status}
                    </Text>
                  </View>
                  <Text style={{ color: theme.textFaint, fontSize: 11, marginTop: 4 }}>
                    {post.type === 'offer' || post.isOffer ? 'Offer' : 'Request'}
                  </Text>
                </View>
              );
            })}

            {/* WISHORA WALLET NAVIGATOR BUTTON (RENAMED FROM MONEY BOX WALLET) */}
            <TouchableOpacity 
              style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, marginTop: 6, marginBottom: 14, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
              onPress={() => setCurrentScreen('money_box')}
            >
              <View style={styles.settingRowLeft}>
                <Ionicons name="wallet-outline" size={20} color={theme.primary} />
                <View style={{ marginLeft: 12 }}>
                  <Text style={[styles.settingRowTitle, { color: theme.text }]}>Wishora Wallet</Text>
                  <Text style={[styles.settingRowDesc, { color: theme.textFaint }]}>View escrow balance, ledger history & accounts</Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.textFaint} />
            </TouchableOpacity>

            {/* Note: "Direct Concierge Voice Call" button block completely removed as requested */}

            <Text style={styles.sectionLabel}>Preferences & Controls</Text>

            <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 8, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
              <View style={styles.settingRowLeft}>
                <Ionicons name={isDark ? 'moon-outline' : 'sunny-outline'} size={20} color={theme.primary} />
                <Text style={[styles.settingRowTitle, { color: theme.text, marginLeft: 12 }]}>
                  {isDark ? 'Dark Mode' : 'Light Mode'}
                </Text>
              </View>
              <Switch
                value={isDark}
                onValueChange={value => setThemeMode(value ? 'dark' : 'light')}
                trackColor={{ false: '#CBD5E1', true: theme.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 8, padding: 14 }]}>
              <View style={styles.settingRowLeft}>
                <Ionicons name="location-outline" size={20} color={theme.primary} />
                <Text style={[styles.settingRowTitle, { color: theme.text, marginLeft: 12 }]}>Delivery Address</Text>
              </View>
              {deliveryAddress ? (
                <>
                  <Text style={{ color: theme.text, fontSize: 14, marginTop: 12 }}>{deliveryAddress}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                    <TouchableOpacity onPress={openDeliveryAddressInMaps} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6 }}>
                      <Ionicons name="map-outline" size={16} color={theme.primary} style={{ marginRight: 6 }} />
                      <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '700' }}>View on Google Maps</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={clearDeliveryAddress} style={{ flexDirection: 'row', alignItems: 'center', padding: 6 }}>
                      <Ionicons name="trash-outline" size={14} color="#DC2626" style={{ marginRight: 4 }} />
                      <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '600' }}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <>
                  <TextInput
                    style={[styles.inputLarge, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border, color: theme.text, marginTop: 12 }]}
                    placeholder="Street address"
                    placeholderTextColor={theme.textFaint}
                    value={deliveryStreet}
                    onChangeText={setDeliveryStreet}
                    autoComplete="street-address"
                  />
                  <TextInput
                    style={[styles.inputLarge, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border, color: theme.text, marginTop: 8 }]}
                    placeholder="City"
                    placeholderTextColor={theme.textFaint}
                    value={deliveryCity}
                    onChangeText={setDeliveryCity}
                  />
                  <TextInput
                    style={[styles.inputLarge, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border, color: theme.text, marginTop: 8 }]}
                    placeholder="State"
                    placeholderTextColor={theme.textFaint}
                    value={deliveryState}
                    onChangeText={setDeliveryState}
                  />
                  <TouchableOpacity
                    style={[styles.primaryActionButton, { marginTop: 10 }]}
                    onPress={saveDeliveryAddress}
                  >
                    <Text style={styles.primaryActionButtonText}>Save Address</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>

            <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 8, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
              <View style={styles.settingRowLeft}>
                <Ionicons name="notifications-outline" size={20} color={theme.primary} />
                <View style={{ marginLeft: 12 }}>
                  <Text style={[styles.settingRowTitle, { color: theme.text }]}>Push Notifications</Text>
                  <Text style={[styles.settingRowDesc, { color: theme.textFaint }]}>Receive instant alerts when someone sponsors</Text>
                </View>
              </View>
              <Switch 
                value={settingsPush} 
                onValueChange={(value) => updateUserSetting('settingsPush', value, setSettingsPush)}
                trackColor={{ false: '#CBD5E1', true: theme.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 8, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
              <View style={styles.settingRowLeft}>
                <Ionicons name="pricetag-outline" size={20} color={theme.primary} />
                <View style={{ marginLeft: 12 }}>
                  <Text style={[styles.settingRowTitle, { color: theme.text }]}>Merchant Price Tracking</Text>
                  <Text style={[styles.settingRowDesc, { color: theme.textFaint }]}>Notify when items on wishlist discount</Text>
                </View>
              </View>
              <Switch 
                value={settingsPriceAlerts} 
                onValueChange={(value) => updateUserSetting('settingsPriceAlerts', value, setSettingsPriceAlerts)}
                trackColor={{ false: '#CBD5E1', true: theme.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 8, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
              <View style={styles.settingRowLeft}>
                <Ionicons name="lock-closed-outline" size={20} color={theme.primary} />
                <View style={{ marginLeft: 12 }}>
                  <Text style={[styles.settingRowTitle, { color: theme.text }]}>Strict Private Circle</Text>
                  <Text style={[styles.settingRowDesc, { color: theme.textFaint }]}>Hide my name from search discovery</Text>
                </View>
              </View>
              <Switch 
                value={settingsPrivateCircle} 
                onValueChange={(value) => updateUserSetting('settingsPrivateCircle', value, setSettingsPrivateCircle)}
                trackColor={{ false: '#CBD5E1', true: theme.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <Text style={styles.sectionLabel}>Support & Legal</Text>

            <TouchableOpacity 
              style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 8, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
              onPress={() => setCurrentScreen('support_chat')}
            >
              <View style={styles.settingRowLeft}>
                <Ionicons name="chatbubbles-outline" size={20} color={theme.primary} />
                <View style={{ marginLeft: 12 }}>
                  <Text style={[styles.settingRowTitle, { color: theme.text }]}>Wishora Support</Text>
                  <Text style={[styles.settingRowDesc, { color: theme.textFaint }]}>Chat with our escrow dispute & support team</Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.textFaint} />
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 8, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
              onPress={() => setIsTermsModalOpen(true)}
            >
              <View style={styles.settingRowLeft}>
                <Ionicons name="document-text-outline" size={20} color={theme.primary} />
                <View style={{ marginLeft: 12 }}>
                  <Text style={[styles.settingRowTitle, { color: theme.text }]}>Terms & Escrow Policy</Text>
                  <Text style={[styles.settingRowDesc, { color: theme.textFaint }]}>Non-cash rules, verification & escrow guarantees</Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.textFaint} />
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.deleteAccountBtn, { marginTop: 8 }]}
              onPress={() => setIsDeleteModalOpen(true)}
            >
              <Ionicons name="trash-outline" size={16} color="#DC2626" style={{ marginRight: 6 }} />
              <Text style={styles.deleteAccountBtnText}>Permanently Delete Account</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={{ alignItems: 'center', marginTop: 18, marginBottom: 28 }}
              onPress={handleAuthSignOut}
            >
              <Text style={{ color: theme.textDim, fontSize: 13, fontWeight: '700' }}>Log Out of Wishora</Text>
            </TouchableOpacity>
          </ScrollView>

          <Modal visible={isEditProfileModalOpen} transparent animationType="slide">
            <View style={styles.modalBackdrop}>
              <View style={[styles.modalBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <Text style={[styles.modalTitle, { color: theme.text }]}>Edit Profile</Text>
                  <TouchableOpacity onPress={() => setIsEditProfileModalOpen(false)}>
                    <Ionicons name="close" size={22} color={theme.textDim} />
                  </TouchableOpacity>
                </View>

                <Text style={[styles.authFieldLabel, { color: theme.textSecondary }]}>Full Name</Text>
                <TextInput
                  style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                  placeholder="Your full name"
                  placeholderTextColor={theme.textFaint}
                  value={editProfileName}
                  onChangeText={setEditProfileName}
                  autoCapitalize="words"
                />

                <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 10 }]}>Username / Handle</Text>
                <TextInput
                  style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                  placeholder="@yourname"
                  placeholderTextColor={theme.textFaint}
                  value={editProfileHandle}
                  onChangeText={setEditProfileHandle}
                  autoCapitalize="none"
                />

                <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 10 }]}>Location</Text>
                <TextInput
                  style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                  placeholder="City, country"
                  placeholderTextColor={theme.textFaint}
                  value={editProfileLocation}
                  onChangeText={setEditProfileLocation}
                />

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                  <TouchableOpacity
                    style={[styles.primaryActionButton, { flex: 1, backgroundColor: theme.surfaceSubtle }]}
                    onPress={() => setIsEditProfileModalOpen(false)}
                  >
                    <Text style={{ color: theme.text, fontWeight: '700' }}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.primaryActionButton, { flex: 1 }]}
                    onPress={handleSaveProfile}
                  >
                    <Text style={styles.primaryActionButtonText}>Save Changes</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>

          {/* TERMS & CONDITIONS MODAL (WITH STRICT ANTI-CASH & ESCROW POLICY) */}
          <Modal visible={isTermsModalOpen} transparent animationType="slide">
            <View style={styles.modalBackdrop}>
              <View style={[styles.modalBox, { backgroundColor: theme.card, borderColor: theme.border, maxHeight: '85%' }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <Text style={[styles.modalTitle, { color: theme.text }]}>Terms & Escrow Policy</Text>
                  <TouchableOpacity onPress={() => setIsTermsModalOpen(false)}>
                    <Ionicons name="close" size={22} color={theme.textDim} />
                  </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} style={{ marginVertical: 6 }}>
                  <Text style={[styles.termsHeading, { color: theme.text }]}>1. Strict Non-Cash & Escrow Direct Fulfillment</Text>
                  <Text style={[styles.termsText, { color: theme.textDim }]}>
                    To safeguard donors and recipients against fraud, Wishora strictly prohibits solicitations for raw cash transfers, wire payouts, or sharing personal bank accounts. All gift sponsorships are held securely in Paystack escrow and disbursed directly to verified item merchants, university fee portals, or delivery partners upon fulfillment.
                  </Text>

                  <Text style={[styles.termsHeading, { color: theme.text }]}>2. Community Offers & Flat Delivery Escrow</Text>
                  <Text style={[styles.termsText, { color: theme.textDim }]}>
                    Community giveaway offers are free items offered by donors. The recipient covers the flat courier delivery fee, which enters Wishora Escrow. Dispatch funds are only released to the logistics partner upon physical recipient OTP confirmation.
                  </Text>

                  <Text style={[styles.termsHeading, { color: theme.text }]}>3. Universal Registry & Store Links</Text>
                  <Text style={[styles.termsText, { color: theme.textDim }]}>
                    Users may aggregate items from verified online vendors (e.g. Jumia Nigeria, Konga, Amazon, Rovingheights). Wishora acts as an escrow registry and discovery platform; retail item warranties are held by the vendor.
                  </Text>

                  <Text style={[styles.termsHeading, { color: theme.text }]}>4. Anti-Fraud & Reservation Locking</Text>
                  <Text style={[styles.termsText, { color: theme.textDim }]}>
                    When a gift is designated as "Reserved" or "Bought", duplicate claims are locked to prevent duplicate purchases. Misrepresenting needs or attempting fraudulent withdrawals will result in immediate permanent account termination.
                  </Text>

                  <Text style={[styles.termsHeading, { color: theme.text }]}>5. Wishora Wallet & Escrow Funds</Text>
                  <Text style={[styles.termsText, { color: theme.textDim }]}>
                    The Wishora Wallet is a dedicated escrow ledger powered by Paystack. Direct unverified cash withdrawals are prohibited. Funds are ring-fenced per user and settled exclusively toward fulfillment milestones.
                  </Text>

                  <Text style={[styles.termsHeading, { color: theme.text }]}>6. Data Privacy & Account Deletion</Text>
                  <Text style={[styles.termsText, { color: theme.textDim }]}>
                    Users maintain full ownership over their registry data. You may permanently purge your account and records at any time using the Delete Account feature.
                  </Text>
                </ScrollView>

                <TouchableOpacity 
                  style={[styles.primaryActionButton, { marginTop: 14 }]} 
                  onPress={() => setIsTermsModalOpen(false)}
                >
                  <Text style={styles.primaryActionButtonText}>I Understand & Agree</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          {/* DELETE ACCOUNT MODAL */}
          <Modal visible={isDeleteModalOpen} transparent animationType="fade">
            <View style={styles.modalBackdrop}>
              <View style={[styles.modalBox, { backgroundColor: theme.card, borderColor: '#EF4444' }]}>
                <Ionicons name="warning-outline" size={36} color="#DC2626" style={{ alignSelf: 'center', marginBottom: 8 }} />
                <Text style={[styles.modalTitle, { color: '#DC2626', textAlign: 'center' }]}>Delete Account</Text>
                <Text style={[styles.modalDesc, { color: theme.textDim, textAlign: 'center' }]}>
                  This action is permanent and irreversible. All your registries, escrow history, friend connections, and profile data will be permanently wiped.
                </Text>
                <Text style={{ color: theme.textDim, fontSize: 12, marginBottom: 6 }}>
                  Type <Text style={{ color: '#DC2626', fontWeight: '800' }}>DELETE</Text> below to confirm:
                </Text>
                <TextInput 
                  style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: '#EF4444' }]}
                  placeholder="DELETE"
                  placeholderTextColor={theme.textFaint}
                  value={deleteConfirmText}
                  onChangeText={setDeleteConfirmText}
                  autoCapitalize="characters"
                />
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                  <TouchableOpacity 
                    style={[styles.primaryActionButton, { flex: 1, backgroundColor: theme.surfaceSubtle }]}
                    onPress={() => {
                      setIsDeleteModalOpen(false);
                      setDeleteConfirmText('');
                    }}
                  >
                    <Text style={{ color: theme.text, fontWeight: '700' }}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                    style={[styles.primaryActionButton, { flex: 1, backgroundColor: '#DC2626' }]}
                    onPress={() => {
                      if (deleteConfirmText.trim() === 'DELETE') {
                        setIsDeleteModalOpen(false);
                        setIsLoggedOut(true);
                        Alert.alert('Account Purged', 'Your account has been deleted permanently.');
                      } else {
                        Alert.alert('Confirmation Mismatch', 'Please type DELETE exactly in capital letters to confirm.');
                      }
                    }}
                  >
                    <Text style={styles.primaryActionButtonText}>Delete Forever</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        </View>
      )}

      {/* ==================================================================== */}
      {/* SCREEN: WISHORA SUPPORT (RENAMED FROM CONCIERGE SUPPORT)              */}
      {/* ==================================================================== */}
      {currentScreen === 'support_chat' && (
        <View style={{ flex: 1, paddingHorizontal: 20 }}>
          <View style={styles.internalHeader}>
            <TouchableOpacity style={styles.backButton} onPress={() => setCurrentScreen('profile')}>
              <Ionicons name="arrow-back" size={20} color={theme.textDim} />
              <Text style={[styles.backButtonText, { color: theme.textDim }]}>Profile</Text>
            </TouchableOpacity>
            
            <View style={{ alignItems: 'center' }}>
              {/* Header title updated to Wishora Support */}
              <Text style={[styles.internalHeaderTitle, { color: theme.text }]}>Wishora Support</Text>
              <Text style={{ color: theme.accentGreen, fontSize: 11, fontWeight: '700' }}>🟢 Online · Verified Escrow Support</Text>
            </View>

            <View style={{ width: 45 }} />
          </View>

          <ScrollView style={[styles.scrollArea, { flex: 1 }]} showsVerticalScrollIndicator={false}>
            {chatMessages.map(msg => (
              <View 
                key={msg.id} 
                style={[
                  styles.chatBubble, 
                  msg.sender === 'user' ? styles.chatBubbleUser : styles.chatBubbleAgent,
                  { backgroundColor: msg.sender === 'user' ? theme.primary : theme.card, borderColor: theme.border }
                ]}
              >
                <Text style={{ color: msg.sender === 'user' ? '#FFF' : theme.text, fontSize: 14, lineHeight: 20 }}>
                  {msg.text}
                </Text>
                <Text style={{ color: msg.sender === 'user' ? 'rgba(255,255,255,0.7)' : theme.textFaint, fontSize: 10, alignSelf: 'flex-end', marginTop: 4 }}>
                  {msg.time}
                </Text>
              </View>
            ))}
          </ScrollView>

          {/* QUICK PROMPT CHIPS (CONCIERGE VOICE CALL CHIP REMOVED) */}
          <View style={{ paddingVertical: 8 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: 'row' }}>
              {['Escrow Guarantee', 'Community Offers', 'Non-Cash Rules', 'OTP Delivery Help', 'Terms of Service'].map((prompt, i) => (
                <TouchableOpacity 
                  key={i} 
                  style={[styles.chip, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border, marginRight: 8 }]}
                  onPress={() => setChatInput(prompt)}
                >
                  <Text style={{ color: theme.textDim, fontSize: 12 }}>{prompt}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={[styles.chatInputRow, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 88 }]}>
              <TextInput 
                style={[styles.chatTextInput, { color: theme.text }]}
                placeholder="Ask Wishora Support anything..."
                placeholderTextColor={theme.textFaint}
                value={chatInput}
                onChangeText={setChatInput}
                onSubmitEditing={handleSendChatMessage}
              />
              <TouchableOpacity style={styles.chatSendBtn} onPress={handleSendChatMessage}>
                <Ionicons name="send" size={16} color="#FFF" />
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      )}

          <Modal
            visible={isSharedPostOpen && !!sharedPost}
            transparent
            animationType="slide"
            onRequestClose={() => setIsSharedPostOpen(false)}
          >
            <View style={styles.modalBackdrop}>
              <View style={[styles.modalBox, { backgroundColor: theme.card, borderColor: theme.border, maxHeight: '85%' }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <Text style={[styles.modalTitle, { color: theme.text }]}>Shared Wishora Post</Text>
                  <TouchableOpacity onPress={() => setIsSharedPostOpen(false)} accessibilityLabel="Close shared post">
                    <Ionicons name="close" size={22} color={theme.textDim} />
                  </TouchableOpacity>
                </View>
                <ScrollView showsVerticalScrollIndicator={false}>
                  <Text style={{ color: theme.textFaint, fontSize: 12, marginBottom: 8 }}>
                    {sharedPost?.authorName || sharedPost?.seekerName || 'Wishora member'}
                    {sharedPost?.authorHandle ? ` · ${sharedPost.authorHandle}` : ''}
                  </Text>
                  <Text style={[styles.modalTitle, { color: theme.text, marginBottom: 8 }]}>{sharedPost?.title}</Text>
                  {sharedPost?.imageUrl ? (
                    <Image source={{ uri: sharedPost.imageUrl }} style={styles.offerImageThumbnail} resizeMode="cover" />
                  ) : null}
                  <Text style={{ color: theme.textDim, fontSize: 14, lineHeight: 20, marginTop: 6 }}>
                    {sharedPost?.description || ''}
                  </Text>
                  <Text style={{ color: theme.textFaint, fontSize: 11, marginTop: 12 }}>
                    {sharedPost?.visibility === 'private_circle' ? 'Private Circle post' : 'Public post'}
                  </Text>
                  <TouchableOpacity
                    style={[styles.primaryActionButton, { marginTop: 16, backgroundColor: theme.surfaceSubtle }]}
                    onPress={() => handleShareItem(sharedPost)}
                  >
                    <Text style={{ color: theme.text, fontWeight: '700' }}>Share this post</Text>
                  </TouchableOpacity>
                  {sharedPost?.isOffer ? (
                    <TouchableOpacity
                      style={[styles.primaryActionButton, { marginTop: 10 }]}
                      disabled={sharedPost.hasClaim || sharedPost.status === 'Claimed'}
                      onPress={() => {
                        setClaimRecipientAddress(deliveryAddress);
                        setSelectedOfferForClaim(sharedPost);
                        setIsSharedPostOpen(false);
                      }}
                    >
                      <Text style={styles.primaryActionButtonText}>
                        {sharedPost.hasClaim || sharedPost.status === 'Claimed' ? 'Already claimed' : 'Claim this offer'}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </ScrollView>
              </View>
            </View>
          </Modal>

      {/* ==================================================================== */}
      {/* RECIPIENT CLAIM & DELIVERY FEE ESCROW CHECKOUT MODAL                 */}
      {/* ==================================================================== */}
      <Modal visible={!!selectedOfferForClaim && !isClaimSuccessModalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBox, { backgroundColor: theme.card, borderColor: theme.border, maxHeight: '90%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Claim Community Giveaway</Text>
              <TouchableOpacity onPress={() => setSelectedOfferForClaim(null)}>
                <Ionicons name="close" size={22} color={theme.textDim} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {selectedOfferForClaim && (
                <View style={[styles.cardSurface, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border, padding: 12, marginBottom: 12 }]}>
                  <Text style={{ color: theme.text, fontSize: 15, fontWeight: '800' }}>{selectedOfferForClaim.title}</Text>
                  <Text style={{ color: theme.textDim, fontSize: 12, marginTop: 2 }}>
                    Offered by: {selectedOfferForClaim.seekerName} ({selectedOfferForClaim.location})
                  </Text>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                    <Text style={{ color: theme.textDim, fontSize: 12 }}>Item Cost:</Text>
                    <Text style={{ color: theme.accentGreen, fontSize: 12, fontWeight: '800' }}>FREE (Giveaway)</Text>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                    <Text style={{ color: theme.textDim, fontSize: 12 }}>Recipient Courier Fee:</Text>
                    <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '800' }}>
                      {formatMoney(selectedOfferForClaim.deliveryFee || 3500)}
                    </Text>
                  </View>
                </View>
              )}

              <View style={[styles.escrowNoticeRow, { marginBottom: 14 }]}>
                <Ionicons name="shield-checkmark" size={18} color={theme.accentGreen} style={{ marginRight: 8 }} />
                <Text style={{ color: theme.textDim, fontSize: 11, flex: 1, lineHeight: 16 }}>
                  <Text style={{ fontWeight: '800', color: theme.text }}>Wishora Escrow Protection:</Text> Your courier fee enters escrow. The giver is notified to hand over the item. The courier is ONLY credited when you confirm physical receipt using your secret OTP.
                </Text>
              </View>

              <Text style={[styles.authFieldLabel, { color: theme.textSecondary }]}>Full Name</Text>
              <TextInput 
                style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                placeholder="Recipient name"
                placeholderTextColor={theme.textFaint}
                value={claimRecipientName}
                onChangeText={setClaimRecipientName}
              />

              <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 10 }]}>Phone Number</Text>
              <TextInput 
                style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                placeholder="e.g. 08012345678"
                placeholderTextColor={theme.textFaint}
                keyboardType="phone-pad"
                value={claimRecipientPhone}
                onChangeText={setClaimRecipientPhone}
              />

              <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 10 }]}>Delivery Address</Text>
              <TextInput 
                style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                placeholder="Street address, City, State"
                placeholderTextColor={theme.textFaint}
                value={claimRecipientAddress}
                onChangeText={setClaimRecipientAddress}
              />

              <Text style={[styles.authFieldLabel, { color: theme.textSecondary, marginTop: 10 }]}>Delivery Notes / Landmark</Text>
              <TextInput 
                style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}
                placeholder="Closest landmark, apartment number..."
                placeholderTextColor={theme.textFaint}
                value={claimRecipientNotes}
                onChangeText={setClaimRecipientNotes}
              />

              <TouchableOpacity 
                style={[styles.primaryActionButton, { marginTop: 18, backgroundColor: '#059669' }]}
                onPress={handleProceedClaim}
              >
                <Ionicons name="card-outline" size={18} color="#FFF" style={{ marginRight: 6 }} />
                <Text style={styles.primaryActionButtonText}>
                  Pay Delivery Fee via Paystack ({formatMoney(selectedOfferForClaim?.deliveryFee || 3500)})
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* CLAIM SUCCESS & OTP VERIFICATION MODAL */}
      <Modal visible={isClaimSuccessModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBox, { backgroundColor: theme.card, borderColor: '#10B981', alignItems: 'center' }]}>
            <View style={[styles.itemEmojiBox, { width: 64, height: 64, borderRadius: 32, backgroundColor: '#ECFDF5', marginBottom: 12 }]}>
              <Ionicons name="checkmark-done" size={32} color="#059669" />
            </View>

            <Text style={[styles.modalTitle, { color: theme.text, textAlign: 'center' }]}>Delivery Escrow Locked! 📦</Text>
            <Text style={[styles.modalDesc, { color: theme.textDim, textAlign: 'center', marginTop: 4 }]}>
              Your delivery fee has been received into Wishora Escrow. Logistics dispatch has been notified.
            </Text>

            <View style={[styles.cardSurface, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border, padding: 16, marginVertical: 14, width: '100%', alignItems: 'center' }]}>
              <Text style={{ color: theme.textFaint, fontSize: 11, fontWeight: '700' }}>YOUR DELIVERY VERIFICATION OTP</Text>
              <Text style={{ color: theme.primary, fontSize: 28, fontWeight: '900', letterSpacing: 4, marginTop: 4 }}>
                {claimOtpCode}
              </Text>
              <Text style={{ color: theme.textDim, fontSize: 11, textAlign: 'center', marginTop: 6, lineHeight: 16 }}>
                Give this OTP to the dispatch courier ONLY after inspecting and receiving the physical item.
              </Text>
            </View>

            <TouchableOpacity 
              style={[styles.primaryActionButton, { width: '100%' }]}
              onPress={() => {
                setIsClaimSuccessModalOpen(false);
                setSelectedOfferForClaim(null);
                setClaimRecipientName('');
                setClaimRecipientPhone('');
                setClaimRecipientAddress(deliveryAddress);
                setClaimRecipientNotes('');
              }}
            >
              <Text style={styles.primaryActionButtonText}>Return to Global Feed</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {currentScreen === 'admin' && isAdmin && (
        <View style={{ flex: 1, paddingHorizontal: 20 }}>
          <View style={styles.internalHeader}>
            <View>
              <Text style={[styles.brandText, { color: theme.text }]}>Admin Dashboard</Text>
              <Text style={{ color: theme.textFaint, fontSize: 11, marginTop: 2 }}>
                {pendingAdminPosts.length} posts waiting for review
              </Text>
            </View>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={{ paddingBottom: 120 }}
            showsVerticalScrollIndicator={false}
          >
            {firestoreError ? (
              <Text style={{ color: '#DC2626', marginBottom: 12 }}>{firestoreError}</Text>
            ) : null}

            <Text style={styles.sectionLabel}>Pending Queue</Text>
            {pendingAdminPosts.length === 0 ? (
              <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, padding: 14, marginBottom: 14 }]}>
                <Text style={{ color: theme.textDim, fontSize: 13 }}>There are no posts waiting for review.</Text>
              </View>
            ) : pendingAdminPosts.map((post) => (
              <View
                key={post.id}
                style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, padding: 14, marginBottom: 12 }]}
              >
                <Text style={{ color: theme.text, fontSize: 15, fontWeight: '800' }}>{post.title || 'Untitled post'}</Text>
                <Text style={{ color: theme.textFaint, fontSize: 11, marginTop: 4 }}>
                  {(post.type === 'offer' || post.isOffer ? 'Offer' : 'Request')}
                  {' · '}{post.authorName || post.seekerName || 'Wishora member'}
                  {' · '}{post.category || 'Uncategorized'}
                </Text>
                <Text style={{ color: theme.textDim, fontSize: 12, marginTop: 8, lineHeight: 17 }}>
                  {post.description || ''}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                  <TouchableOpacity
                    style={[styles.primaryActionButton, { flex: 1, marginTop: 0, backgroundColor: theme.accentGreen }]}
                    disabled={moderatingPostId === post.id}
                    onPress={() => moderatePost(post.id, 'approved')}
                  >
                    <Text style={styles.primaryActionButtonText}>Approve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.primaryActionButton, { flex: 1, marginTop: 0, backgroundColor: '#DC2626' }]}
                    disabled={moderatingPostId === post.id}
                    onPress={() => moderatePost(post.id, 'rejected')}
                  >
                    <Text style={styles.primaryActionButtonText}>Reject</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}

            <Text style={styles.sectionLabel}>All Requests &amp; Offers</Text>
            {adminPosts.length === 0 ? (
              <View style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, padding: 14, marginBottom: 14 }]}>
                <Text style={{ color: theme.textDim, fontSize: 13 }}>No posts have been submitted yet.</Text>
              </View>
            ) : adminPosts.map((post) => {
              const claimStatus = post.isOffer ? claimStatusByPostId.get(post.id) : null;
              const hasOpenClaim = claimStatus === 'Claimed' || claimStatus === 'Disputed';
              return (
                <View
                  key={post.id}
                  style={[styles.cardSurface, { backgroundColor: theme.card, borderColor: theme.border, padding: 14, marginBottom: 12 }]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                    <Text style={{ flex: 1, color: theme.text, fontSize: 14, fontWeight: '800' }}>
                      {post.title || 'Untitled post'}
                    </Text>
                    <Text style={{ color: post.moderationStatus === 'approved' ? theme.accentGreen : post.moderationStatus === 'rejected' ? '#DC2626' : '#D97706', fontSize: 10, fontWeight: '800', textTransform: 'capitalize' }}>
                      {post.moderationStatus || 'unreviewed'}
                    </Text>
                  </View>
                  <Text style={{ color: theme.textFaint, fontSize: 11, marginTop: 4 }}>
                    {post.type === 'offer' || post.isOffer ? 'Offer' : 'Request'}
                    {' · '}{post.authorName || post.seekerName || 'Wishora member'}
                    {' · '}{post.category || 'Uncategorized'}
                  </Text>
                  {post.isOffer ? (
                    <View style={{ marginTop: 10 }}>
                      <Text style={{ color: theme.textDim, fontSize: 12 }}>
                        Claim status: {claimStatus || 'Unclaimed'}
                      </Text>
                      {hasOpenClaim ? (
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                          {claimStatus === 'Claimed' ? (
                            <TouchableOpacity
                              style={[styles.primaryActionButton, { flex: 1, marginTop: 0, backgroundColor: '#D97706' }]}
                              disabled={updatingClaimPostId === post.id}
                              onPress={() => updateClaimStatus(post.id, 'Disputed')}
                            >
                              <Text style={styles.primaryActionButtonText}>Flag Dispute</Text>
                            </TouchableOpacity>
                          ) : null}
                          <TouchableOpacity
                            style={[styles.primaryActionButton, { flex: 1, marginTop: 0, backgroundColor: theme.accentGreen }]}
                            disabled={updatingClaimPostId === post.id}
                            onPress={() => updateClaimStatus(post.id, 'Resolved')}
                          >
                            <Text style={styles.primaryActionButtonText}>Resolve</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.primaryActionButton, { flex: 1, marginTop: 0, backgroundColor: '#DC2626' }]}
                            disabled={updatingClaimPostId === post.id}
                            onPress={() => updateClaimStatus(post.id, 'Cancelled')}
                          >
                            <Text style={styles.primaryActionButtonText}>Cancel</Text>
                          </TouchableOpacity>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* ==================================================================== */}
      {/* BOTTOM NAVIGATION BAR (POLISHED LIGHT THEME)                         */}
      {/* ==================================================================== */}
      <View style={[styles.bottomNavContainer, {
        paddingBottom: Math.max(insets.bottom, 16),
        backgroundColor: isDark ? '#121212' : '#FFFFFF'
      }]}>
        <View style={[styles.bottomNavPill, { backgroundColor: theme.card, borderColor: theme.border, shadowColor: theme.shadow }]}>
          <TouchableOpacity style={styles.navItem} onPress={() => setCurrentScreen('home')}>
            <Ionicons name="list-outline" size={21} color={currentScreen === 'home' ? theme.primary : theme.textMuted} />
            <Text style={[styles.navItemLabel, { color: currentScreen === 'home' ? theme.primary : theme.textMuted }]}>My Lists</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navItem} onPress={() => setCurrentScreen('discover')}>
            <Ionicons name="compass-outline" size={21} color={currentScreen === 'discover' ? theme.primary : theme.textMuted} />
            <Text style={[styles.navItemLabel, { color: currentScreen === 'discover' ? theme.primary : theme.textMuted }]}>Discover</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navItem} onPress={() => setCurrentScreen('feed')}>
            <Ionicons name="globe-outline" size={22} color={currentScreen === 'feed' ? theme.primary : theme.textMuted} />
            <Text style={[styles.navItemLabel, { color: currentScreen === 'feed' ? theme.primary : theme.textMuted }]}>Global Feed</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navItem} onPress={() => setCurrentScreen('alerts')}>
            <Ionicons name="notifications-outline" size={21} color={currentScreen === 'alerts' ? theme.primary : theme.textMuted} />
            <Text style={[styles.navItemLabel, { color: currentScreen === 'alerts' ? theme.primary : theme.textMuted }]}>Activity</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navItem} onPress={() => setCurrentScreen('profile')}>
            <Ionicons name="person-circle-outline" size={21} color={currentScreen === 'profile' ? theme.primary : theme.textMuted} />
            <Text style={[styles.navItemLabel, { color: currentScreen === 'profile' ? theme.primary : theme.textMuted }]}>Profile</Text>
          </TouchableOpacity>

          {isAdmin ? (
            <TouchableOpacity style={styles.navItem} onPress={() => setCurrentScreen('admin')}>
              <Ionicons name="shield-checkmark-outline" size={21} color={currentScreen === 'admin' ? theme.primary : theme.textMuted} />
              <Text style={[styles.navItemLabel, { color: currentScreen === 'admin' ? theme.primary : theme.textMuted }]}>Admin</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  );
}

// ============================================================================
// STYLESHEET (CLEAN, HIGH-CONTRAST LIGHT THEME)
// ============================================================================
const styles = StyleSheet.create({
  container: { flex: 1 },
  authSpaciousContainer: { paddingHorizontal: 24, paddingTop: 36, paddingBottom: 60 },
  authHeroSection: { alignItems: 'center', marginBottom: 28 },
  liquidAppIcon: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, marginBottom: 14 },
  authBrandTitle: { fontSize: 28, fontWeight: '900', letterSpacing: 2 },
  authTagline: { fontSize: 13, textAlign: 'center', marginTop: 6, paddingHorizontal: 20, lineHeight: 18 },
  liquidSlidePillTrack: { flexDirection: 'row', borderRadius: 20, padding: 4, borderWidth: 1, marginBottom: 20 },
  liquidSlidePillTab: { flex: 1, paddingVertical: 11, alignItems: 'center', borderRadius: 16 },
  liquidSlidePillActive: { backgroundColor: '#4F46E5', shadowColor: '#4F46E5', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 6 },
  liquidSlidePillText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  liquidSlidePillTextActive: { color: '#FFF', fontWeight: '800' },
  cardSurface: { borderRadius: 22, padding: 20, borderWidth: 1, shadowColor: 'rgba(15, 23, 42, 0.05)', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 1, shadowRadius: 10, elevation: 2 },
  authFieldSpacing: { marginBottom: 16 },
  authFieldLabel: { fontSize: 13, fontWeight: '700', marginBottom: 8 },
  authInputBox: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, height: 52 },
  authTextInput: { flex: 1, fontSize: 15 },
  primaryActionButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#4F46E5', paddingVertical: 14, borderRadius: 16, marginTop: 8 },
  primaryActionButtonText: { color: '#FFF', fontSize: 15, fontWeight: '800' },
  authDividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 20 },
  authDividerBar: { flex: 1, height: 1 },
  authDividerText: { fontSize: 12, marginHorizontal: 12, fontWeight: '600' },
  authSocialRow: { flexDirection: 'column', gap: 10 },
  authSocialPill: { width: '100%', minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, borderRadius: 28, borderWidth: 1, position: 'relative' },
  authGooglePill: { backgroundColor: '#FFFFFF', borderColor: '#DADCE0' },
  authApplePill: { backgroundColor: '#000000', borderColor: '#000000' },
  authSocialIcon: { position: 'absolute', left: 18, width: 22, height: 22 },
  authSocialPillText: { fontSize: 14, fontWeight: '700', textAlign: 'center' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12 },
  brandText: { fontSize: 24, fontWeight: '900', letterSpacing: -0.5 },
  topBarPostButton: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, gap: 4 },
  topBarPostButtonText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  scrollArea: { flex: 1 },
  heroSection: { paddingHorizontal: 20, paddingVertical: 14 },
  heroTitle: { fontSize: 26, fontWeight: '900', lineHeight: 32, letterSpacing: -0.5 },
  heroSub: { fontSize: 13, marginTop: 6, lineHeight: 18 },
  sectionLabel: { fontSize: 11, color: '#64748B', fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1.2, marginTop: 18, marginBottom: 10 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  tagBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, borderWidth: 1 },
  tagText: { fontSize: 11, fontWeight: '700' },
  circularShareButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 18, fontWeight: '800', marginBottom: 2 },
  cardSubtitle: { fontSize: 13, marginBottom: 10 },
  progressBarBg: { height: 6, borderRadius: 3, marginBottom: 10, overflow: 'hidden' },
  progressBarFill: { height: '100%', borderRadius: 3 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  metaText: { fontSize: 12 },
  metaBold: { fontWeight: '700' },
  globalFeedBanner: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 20, borderRadius: 20, padding: 16, borderWidth: 1, marginTop: 8, marginBottom: 16 },
  globalFeedBannerIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  categoryFilterChip: { paddingHorizontal: 15, paddingVertical: 8, borderRadius: 18, borderWidth: 1, marginRight: 8, backgroundColor: '#FFFFFF' },
  categoryFilterChipActive: { backgroundColor: '#4F46E5', borderColor: '#4F46E5' },
  categoryFilterChipText: { fontSize: 12 },
  seekerAvatarCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  urgentBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1 },
  urgentBadgeText: { fontSize: 10, fontWeight: '800' },
  escrowNoticeRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8FAFC', borderRadius: 14, padding: 10, borderWidth: 1, borderColor: '#E2E8F0', marginVertical: 6 },
  offerImageContainer: { width: '100%', height: 175, borderRadius: 16, overflow: 'hidden', marginVertical: 8, position: 'relative' },
  offerImageThumbnail: { width: '100%', height: '100%' },
  deliveryBadgeOverlay: { position: 'absolute', bottom: 8, left: 8, backgroundColor: 'rgba(15, 23, 42, 0.85)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, flexDirection: 'row', alignItems: 'center' },
  imagePickerDashedBox: { width: '100%', height: 130, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  offerImagePickedPreview: { width: '100%', height: 170, borderRadius: 16, marginBottom: 8 },
  removeImagePill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, borderWidth: 1 },
  internalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14 },
  backButton: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  backButtonText: { fontSize: 15, fontWeight: '600' },
  internalHeaderTitle: { fontSize: 18, fontWeight: '800' },
  inputLarge: { borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, height: 52, fontSize: 14 },
  visibilityContainer: { flexDirection: 'row', gap: 12, marginTop: 6 },
  visCard: { flex: 1, borderRadius: 18, padding: 14, borderWidth: 1 },
  visTitle: { fontSize: 14, fontWeight: '800', marginTop: 8 },
  visDesc: { fontSize: 11, marginTop: 2 },
  chipCloud: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6, marginBottom: 16 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: 1 },
  chipText: { fontSize: 12, fontWeight: '600' },
  detailHero: { marginBottom: 16 },
  detailMainTitle: { fontSize: 24, fontWeight: '900', marginTop: 6 },
  detailStatsBlock: { flexDirection: 'row', justifyContent: 'space-around', borderRadius: 18, paddingVertical: 14, marginTop: 14, borderWidth: 1 },
  statNode: { alignItems: 'center' },
  statVal: { fontSize: 18, fontWeight: '900' },
  statLbl: { fontSize: 11, marginTop: 2 },
  itemEmojiBox: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  itemName: { fontSize: 15, fontWeight: '700' },
  itemStore: { fontSize: 11, marginTop: 2 },
  itemPrice: { fontSize: 14, fontWeight: '800' },
  statusIndicator: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1, marginTop: 4 },
  statusText: { fontSize: 10, fontWeight: '800' },
  profileAvatarLarge: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, position: 'relative' },
  profileAvatarImage: { width: '100%', height: '100%', borderRadius: 42 },
  profileAvatarAddBadge: { position: 'absolute', right: -2, bottom: -2, width: 25, height: 25, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#4F46E5', borderWidth: 2, borderColor: '#FFFFFF' },
  profileName: { fontSize: 22, fontWeight: '900', marginTop: 10 },
  profileHandle: { fontSize: 12, marginTop: 2 },
  outlinedPillButton: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed' },
  settingRowLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  settingRowTitle: { fontSize: 14, fontWeight: '700' },
  settingRowDesc: { fontSize: 11, marginTop: 1 },
  deleteAccountBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 18, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FCA5A5', marginTop: 6 },
  deleteAccountBtnText: { color: '#DC2626', fontSize: 14, fontWeight: '800' },
  chatBubble: { maxWidth: '82%', padding: 12, borderRadius: 18, marginBottom: 10, borderWidth: 1 },
  chatBubbleAgent: { alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  chatBubbleUser: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  chatInputRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 24, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1 },
  chatTextInput: { flex: 1, fontSize: 14, paddingVertical: 8, paddingHorizontal: 8 },
  chatSendBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#4F46E5', alignItems: 'center', justifyContent: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  modalBox: { width: '100%', borderRadius: 24, padding: 22, borderWidth: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.15, shadowRadius: 16, elevation: 5 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  modalDesc: { fontSize: 13, lineHeight: 18, marginTop: 4, marginBottom: 12 },
  modalInput: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, height: 48, fontSize: 14, marginVertical: 6 },
  termsHeading: { fontSize: 13, fontWeight: '800', marginTop: 12, marginBottom: 4 },
  termsText: { fontSize: 12, lineHeight: 18 },
  bottomNavContainer: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 16, zIndex: 1000, elevation: 20 },
  bottomNavPill: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', borderRadius: 32, height: 64, borderWidth: 1, elevation: 8, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 12 },
  navItem: { alignItems: 'center', justifyContent: 'center', height: '100%', flex: 1 },
  navItemLabel: { fontSize: 10, fontWeight: '700', marginTop: 3 }
});
