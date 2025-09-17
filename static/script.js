document.addEventListener('DOMContentLoaded', function() {
    // Set today's date as default in date input
    const dateInput = document.getElementById('date');
    if (dateInput) {
        dateInput.value = new Date().toISOString().split('T')[0];
    }
    
    // Initialize the dashboard functionality
    if (document.getElementById('expenseDashboard')) {
        initDashboard();
    }
});

// Chart.js plugin to display text in the middle of a doughnut chart
const doughnutText = {
    id: 'doughnutText',
    afterDraw(chart, args, options) {
        if (chart.data.datasets[0].data.length === 0) {
            let { ctx, width, height } = chart;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = '16px "Poppins", sans-serif';
            ctx.fillStyle = '#8A8A8E';
            ctx.fillText('No expense data to display', width / 2, height / 2);
            ctx.restore();
        }
    }
};

async function initDashboard() {
    const expenseForm = document.getElementById('expenseForm');
    const expenseList = document.getElementById('expenseList');
    const timeFilter = document.getElementById('timeFilter');
    const weekTotalEl = document.getElementById('weekTotal');
    const monthTotalEl = document.getElementById('monthTotal');
    
    // Chart setup
    const ctx = document.getElementById('expenseChart').getContext('2d');
    const expenseChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: [],
            datasets: [{
                data: [],
                backgroundColor: ['#5E5CE6', '#34C759', '#FF9500', '#FF3B30', '#5AC8FA', '#AF52DE', '#FFCC00'],
                borderColor: '#F5F7FA',
                borderWidth: 4,
                hoverOffset: 10
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '70%',
            plugins: {
                legend: { position: 'bottom', labels: { usePointStyle: true, padding: 20, font: { family: "'Poppins', sans-serif" } } },
                tooltip: { callbacks: { label: (context) => ` ${context.label}: ₹${context.raw.toFixed(2)}` } }
            }
        },
        plugins: [doughnutText]
    });

    let expenses = [];

    // --- API Functions ---
    async function fetchExpenses() {
        try {
            showLoadingState();
            const res = await fetch('/api/expenses');
            if (res.status === 401) {
                window.location.href = '/login';
                return;
            }
            if (!res.ok) throw new Error('Network response was not ok');
            expenses = await res.json();
            render();
        } catch (error) {
            console.error('Error fetching expenses:', error);
            showError('Failed to load expenses.');
        } finally {
            hideLoadingState();
        }
    }

    async function addExpense(expenseData) {
        try {
            const res = await fetch('/api/expenses', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(expenseData)
            });
            if (res.status === 401) { window.location.href = '/login'; return; }
            if (!res.ok) throw new Error('Server error');

            const newExpense = await res.json();
            expenses.unshift(newExpense);
            render();
            showSuccess('Expense added successfully!');
            expenseForm.reset();
            document.getElementById('date').value = new Date().toISOString().split('T')[0];
        } catch (error) {
            console.error('Error adding expense:', error);
            showError('Could not add expense.');
        }
    }

    async function deleteExpense(id) {
        try {
            const res = await fetch(`/api/expenses/${id}`, { method: 'DELETE' });
            if (res.status === 401) { window.location.href = '/login'; return; }
            if (!res.ok) throw new Error('Server error');
            
            expenses = expenses.filter(e => e.id !== id);
            render();
            showSuccess('Expense deleted.');
        } catch (error) {
            console.error('Error deleting expense:', error);
            showError('Could not delete expense.');
        }
    }

    // --- Rendering and UI Update Functions ---
    function render() {
        renderExpenseList();
        updateSummary();
        updateChart();
    }

    function renderExpenseList() {
        const filter = timeFilter.value;
        const filteredExpenses = getFilteredExpenses(filter);

        if (!filteredExpenses.length) {
            expenseList.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">No expenses found for this period.</td></tr>';
            return;
        }

        expenseList.innerHTML = filteredExpenses
            .sort((a, b) => new Date(b.date) - new Date(a.date))
            .map(exp => `
                <tr>
                    <td>${new Date(exp.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                    <td><span class="badge bg-secondary">${exp.category}</span></td>
                    <td>${exp.description || '-'}</td>
                    <td class="text-end fw-bold">₹${parseFloat(exp.amount).toFixed(2)}</td>
                    <td class="text-center">
                        <button class="btn btn-sm btn-outline-danger delete-btn" data-id="${exp.id}" aria-label="Delete expense">
                            <i class="fas fa-trash-alt"></i>
                        </button>
                    </td>
                </tr>
            `).join('');
    }

    function updateSummary() {
        const weekSum = getFilteredExpenses('week').reduce((sum, exp) => sum + parseFloat(exp.amount), 0);
        const monthSum = getFilteredExpenses('month').reduce((sum, exp) => sum + parseFloat(exp.amount), 0);
        
        weekTotalEl.textContent = `₹${weekSum.toFixed(2)}`;
        monthTotalEl.textContent = `₹${monthSum.toFixed(2)}`;
    }

    function updateChart() {
        const categories = {};
        expenses.forEach(e => {
            categories[e.category] = (categories[e.category] || 0) + parseFloat(e.amount);
        });
        
        expenseChart.data.labels = Object.keys(categories);
        expenseChart.data.datasets[0].data = Object.values(categories);
        expenseChart.update();
    }

    function getFilteredExpenses(filter) {
        const now = new Date();
        if (filter === 'week') {
            const startOfWeek = new Date(now.setDate(now.getDate() - now.getDay()));
            return expenses.filter(e => new Date(e.date) >= startOfWeek);
        }
        if (filter === 'month') {
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
            return expenses.filter(e => new Date(e.date) >= startOfMonth);
        }
        return expenses;
    }
    
    // --- Event Listeners ---
    expenseForm.addEventListener('submit', function(e) {
        e.preventDefault();
        const expenseData = {
            amount: parseFloat(document.getElementById('amount').value),
            category: document.getElementById('category').value,
            date: document.getElementById('date').value,
            description: document.getElementById('description').value.trim()
        };

        if (isNaN(expenseData.amount) || expenseData.amount <= 0 || !expenseData.category || !expenseData.date) {
            showError('Please fill all required fields correctly.');
            return;
        }
        addExpense(expenseData);
    });

    expenseList.addEventListener('click', function(e) {
        const deleteButton = e.target.closest('.delete-btn');
        if (deleteButton) {
            const expenseId = parseInt(deleteButton.dataset.id, 10);
            if (confirm('Are you sure you want to delete this expense?')) {
                deleteExpense(expenseId);
            }
        }
    });

    timeFilter.addEventListener('change', renderExpenseList);

    // --- UI Utility Functions ---
    function showLoadingState() {
        expenseList.innerHTML = '<tr><td colspan="5" class="text-center py-4"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading...</span></div></td></tr>';
    }

    function hideLoadingState() {
        // The render function replaces the loading state, so this can be empty.
    }

    function createToast(message, type) {
        const toastContainer = document.createElement('div');
        toastContainer.style.position = 'fixed';
        toastContainer.style.bottom = '20px';
        toastContainer.style.right = '20px';
        toastContainer.style.zIndex = '1050';
        document.body.appendChild(toastContainer);

        const toast = document.createElement('div');
        toast.className = `toast show align-items-center text-white bg-${type} border-0`;
        toast.innerHTML = `
            <div class="d-flex">
                <div class="toast-body">${message}</div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
            </div>
        `;
        toastContainer.appendChild(toast);
        
        setTimeout(() => {
            new bootstrap.Toast(toast).hide();
            setTimeout(() => toastContainer.remove(), 500);
        }, 3000);
    }

    const showError = (message) => createToast(message, 'danger');
    const showSuccess = (message) => createToast(message, 'success');

    // Initial fetch
    fetchExpenses();
}

// Check if we are on the dashboard page before initializing
if(document.querySelector("#expenseForm")) {
    initDashboard();
}