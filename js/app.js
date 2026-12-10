document.addEventListener('DOMContentLoaded', async () => {
    try {
        await checkUser();
        const activePage = document.querySelector('.page.active')?.id;
        if (activePage === 'feed') await fetchPosts();
        if (activePage === 'requests') await fetchRequests();
        if (activePage === 'event') await fetchContestSafe();
    } catch (error) {
        console.error('CTIP site initialization failed:', error);
    }
});
