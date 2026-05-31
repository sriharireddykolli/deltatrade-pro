// Simulated Authentication Manager
const AuthService = {
    // Check if the user is currently logged in
    isAuthenticated() {
        return localStorage.getItem('dt_logged_in') === 'true';
    },

    // Get current user information
    getCurrentUser() {
        return {
            username: localStorage.getItem('dt_username') || 'Guest Trader',
            clientId: localStorage.getItem('dt_client_id') || 'DEMO1000'
        };
    },

    // Login user
    login(username, password) {
        // Accept any input for convenience, but simulated validation
        if (!username || !password) {
            return { success: false, error: 'Username and password/PIN are required' };
        }
        
        localStorage.setItem('dt_logged_in', 'true');
        localStorage.setItem('dt_username', username);
        localStorage.setItem('dt_client_id', username.toUpperCase());
        return { success: true };
    },

    // Logout user
    logout() {
        localStorage.removeItem('dt_logged_in');
        localStorage.removeItem('dt_username');
        localStorage.removeItem('dt_client_id');
    },

    // Helper to toggle screens based on auth status
    initUI() {
        const loginOverlay = document.getElementById('login-overlay');
        const appContainer = document.getElementById('app-container');
        const displayUsername = document.getElementById('display-username');

        if (this.isAuthenticated()) {
            loginOverlay.classList.add('hidden');
            appContainer.classList.remove('hidden');
            displayUsername.textContent = this.getCurrentUser().username;
        } else {
            loginOverlay.classList.remove('hidden');
            appContainer.classList.add('hidden');
        }
    }
};

// Export to window object for global availability
window.AuthService = AuthService;
