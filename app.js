class PlanarTriangulatedGraph {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.setupCanvas();
        
        // Graph data structures
        this.vertices = new Map(); // id -> {id, x, y, color, visible}
        this.edges = new Set(); // Set of "v1-v2" strings
        this.periphery = []; // Array of vertex ids in clockwise order
        this.nextVertexId = 1;
        
        // Display settings
        this.zoom = 1.0;
        this.panX = 0;
        this.panY = 0;
        this.vertexRadius = 8;
        this.showIndices = false;
        this.selectedVertices = [];
        this.hoveredVertex = null;
        
        // Color palette
        this.colors = {
            1: '#3498db', // Blue
            2: '#e74c3c', // Red  
            3: '#2ecc71', // Green
            4: '#f39c12'  // Orange
        };
        
        // Interaction state
        this.isSelectingVertices = false;
        this.selectionStep = 0; // 0: not selecting, 1: select Vp, 2: select Vq
        this.isDragging = false;
        this.dragStartX = 0;
        this.dragStartY = 0;
        this.currentMode = 'ready';
        this.vertexLimit = null;
        
        this.setupEventListeners();
        this.setupUI();
        this.updateStatus();
        
        // Hide instructions after 5 seconds
        setTimeout(() => {
            const instructions = document.getElementById('instructions');
            if (instructions) {
                instructions.classList.add('fade-out');
            }
        }, 5000);
    }
    
    setupCanvas() {
        // Setup high DPI support
        const rect = this.canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        this.canvas.width = rect.width * dpr;
        this.canvas.height = rect.height * dpr;
        this.ctx.scale(dpr, dpr);
        this.canvas.style.width = rect.width + 'px';
        this.canvas.style.height = rect.height + 'px';
        
        this.canvasWidth = rect.width;
        this.canvasHeight = rect.height;
        this.centerX = this.canvasWidth / 2;
        this.centerY = this.canvasHeight / 2;
    }
    
    setupEventListeners() {
        // Canvas mouse events
        this.canvas.addEventListener('mousedown', this.handleMouseDown.bind(this));
        this.canvas.addEventListener('mousemove', this.handleMouseMove.bind(this));
        this.canvas.addEventListener('mouseup', this.handleMouseUp.bind(this));
        this.canvas.addEventListener('wheel', this.handleWheel.bind(this));
        this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
        
        // Keyboard events
        document.addEventListener('keydown', this.handleKeyDown.bind(this));
        
        // Window resize
        window.addEventListener('resize', () => {
            this.setupCanvas();
            this.draw();
        });
    }
    
    setupUI() {
        // Command buttons
        document.getElementById('startBtn').addEventListener('click', () => this.startBasicGraph());
        document.getElementById('randomAddBtn').addEventListener('click', () => this.addRandomVertex());
        document.getElementById('addVertexBtn').addEventListener('click', () => this.startVertexSelection());
        document.getElementById('goToVertexBtn').addEventListener('click', () => this.goToVertex());
        document.getElementById('centerBtn').addEventListener('click', () => this.centerGraph());
        document.getElementById('zoomInBtn').addEventListener('click', () => this.zoomIn());
        document.getElementById('zoomOutBtn').addEventListener('click', () => this.zoomOut());
        document.getElementById('toggleDisplayBtn').addEventListener('click', () => this.toggleDisplay());
        document.getElementById('redrawBtn').addEventListener('click', () => this.redrawGraph());
        
        // Settings
        document.getElementById('vertexSize').addEventListener('input', (e) => {
            this.vertexRadius = parseInt(e.target.value);
            this.draw();
        });
        
        document.getElementById('colorPalette').addEventListener('change', (e) => {
            if (this.selectedVertices.length > 0) {
                const color = parseInt(e.target.value);
                this.selectedVertices.forEach(id => {
                    if (this.vertices.has(id)) {
                        this.vertices.get(id).color = color;
                    }
                });
                this.draw();
            }
        });
        
        // Modal events - Fix the modal hiding issue
        const modalCloseBtn = document.getElementById('modalClose');
        const modalOkBtn = document.getElementById('modalOk');
        const modal = document.getElementById('messageModal');
        
        if (modalCloseBtn) {
            modalCloseBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.hideModal();
            });
        }
        
        if (modalOkBtn) {
            modalOkBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.hideModal();
            });
        }
        
        // Click outside modal to close
        if (modal) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    this.hideModal();
                }
            });
        }
        
        // Enter key for vertex limit input
        document.getElementById('vertexLimit').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.goToVertex();
        });
    }
    
    handleMouseDown(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        if (this.isSelectingVertices) {
            const vertex = this.getVertexAt(x, y);
            if (vertex && this.periphery.includes(vertex.id)) {
                this.selectVertexForAddition(vertex.id);
            }
            return;
        }
        
        // Start dragging for panning
        this.isDragging = true;
        this.dragStartX = x;
        this.dragStartY = y;
        this.canvas.style.cursor = 'grabbing';
    }
    
    handleMouseMove(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        if (this.isDragging && !this.isSelectingVertices) {
            // Pan the graph
            const deltaX = x - this.dragStartX;
            const deltaY = y - this.dragStartY;
            this.panX += deltaX;
            this.panY += deltaY;
            this.dragStartX = x;
            this.dragStartY = y;
            this.draw();
            return;
        }
        
        // Handle hover effects
        const vertex = this.getVertexAt(x, y);
        if (vertex !== this.hoveredVertex) {
            this.hoveredVertex = vertex;
            this.updateTooltip(e, vertex);
            this.draw();
        }
    }
    
    handleMouseUp(e) {
        this.isDragging = false;
        this.canvas.style.cursor = this.isSelectingVertices ? 'crosshair' : 'grab';
    }
    
    handleWheel(e) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? 0.9 : 1.1;
        this.zoom *= delta;
        this.zoom = Math.max(0.1, Math.min(5.0, this.zoom));
        this.updateStatus();
        this.draw();
    }
    
    handleKeyDown(e) {
        // Don't handle keyboard shortcuts if modal is open
        if (!document.getElementById('messageModal').classList.contains('hidden')) {
            if (e.key === 'Escape') {
                this.hideModal();
            }
            return;
        }
        
        switch(e.key.toLowerCase()) {
            case 's': this.startBasicGraph(); break;
            case 'r': this.addRandomVertex(); break;
            case 'a': this.startVertexSelection(); break;
            case 'c': this.centerGraph(); break;
            case 't': this.toggleDisplay(); break;
            case '+': case '=': this.zoomIn(); break;
            case '-': this.zoomOut(); break;
            case 'escape': this.cancelSelection(); break;
        }
    }
    
    getVertexAt(x, y) {
        for (const [id, vertex] of this.vertices) {
            if (!vertex.visible) continue;
            const screenX = vertex.x * this.zoom + this.panX + this.centerX;
            const screenY = vertex.y * this.zoom + this.panY + this.centerY;
            const distance = Math.sqrt((x - screenX) ** 2 + (y - screenY) ** 2);
            if (distance <= this.vertexRadius * this.zoom + 5) {
                return vertex;
            }
        }
        return null;
    }
    
    startBasicGraph() {
        this.vertices.clear();
        this.edges.clear();
        this.periphery = [];
        this.nextVertexId = 1;
        this.selectedVertices = [];
        this.vertexLimit = null;
        this.cancelSelection();
        
        // Create equilateral triangle
        const size = 80;
        const centerX = 0;
        const centerY = 0;
        
        // Calculate vertices of equilateral triangle
        const v1 = { id: 1, x: centerX, y: centerY - size, color: 1, visible: true };
        const v2 = { id: 2, x: centerX - size * Math.cos(Math.PI/6), y: centerY + size * Math.sin(Math.PI/6), color: 1, visible: true };
        const v3 = { id: 3, x: centerX + size * Math.cos(Math.PI/6), y: centerY + size * Math.sin(Math.PI/6), color: 1, visible: true };
        
        this.vertices.set(1, v1);
        this.vertices.set(2, v2);
        this.vertices.set(3, v3);
        
        this.edges.add('1-2');
        this.edges.add('2-3');
        this.edges.add('3-1');
        
        this.periphery = [1, 2, 3]; // Clockwise order
        this.nextVertexId = 4;
        
        this.currentMode = 'ready';
        this.centerGraph();
        this.updateStatus();
        this.draw();
    }
    
    startVertexSelection() {
        if (this.periphery.length < 2) {
            this.showMessage('Error', 'Need at least 2 vertices on periphery to add a new vertex.');
            return;
        }
        
        this.isSelectingVertices = true;
        this.selectionStep = 1;
        this.selectedVertices = [];
        this.currentMode = 'selecting Vp';
        this.canvas.style.cursor = 'crosshair';
        this.updateStatus();
        this.draw();
    }
    
    selectVertexForAddition(vertexId) {
        if (this.selectionStep === 1) {
            this.selectedVertices = [vertexId];
            this.selectionStep = 2;
            this.currentMode = 'selecting Vq';
            this.updateStatus();
            this.draw();
        } else if (this.selectionStep === 2) {
            if (vertexId === this.selectedVertices[0]) {
                this.showMessage('Error', 'Vq must be different from Vp. Please select a different vertex.');
                return;
            }
            this.selectedVertices.push(vertexId);
            this.addVertexBetween(this.selectedVertices[0], vertexId);
            this.cancelSelection();
        }
    }
    
    addVertexBetween(vpId, vqId) {
        // Find the vertices between vp and vq on periphery (clockwise)
        const vpIndex = this.periphery.indexOf(vpId);
        const vqIndex = this.periphery.indexOf(vqId);
        
        if (vpIndex === -1 || vqIndex === -1) {
            this.showMessage('Error', 'Selected vertices are not on the periphery.');
            return;
        }
        
        // Get vertices between vp and vq (clockwise)
        const connectedVertices = [];
        let currentIndex = vpIndex;
        connectedVertices.push(this.periphery[currentIndex]);
        
        while (currentIndex !== vqIndex) {
            currentIndex = (currentIndex + 1) % this.periphery.length;
            connectedVertices.push(this.periphery[currentIndex]);
        }
        
        if (connectedVertices.length < 2) {
            this.showMessage('Error', 'Need to connect to at least 2 vertices.');
            return;
        }
        
        // Calculate position for new vertex
        const newVertex = this.calculateNewVertexPosition(connectedVertices);
        if (!newVertex) {
            this.showMessage('Error', 'Could not find valid position for new vertex.');
            return;
        }
        
        // Add vertex and edges
        this.vertices.set(this.nextVertexId, newVertex);
        
        // Connect to all vertices in the range
        connectedVertices.forEach(vId => {
            const edgeKey = this.nextVertexId < vId ? `${this.nextVertexId}-${vId}` : `${vId}-${this.nextVertexId}`;
            this.edges.add(edgeKey);
        });
        
        // Update periphery - remove internal vertices and add new vertex
        const newPeriphery = [...this.periphery];
        
        // Find where to insert the new vertex in periphery
        let insertIndex = vpIndex;
        
        // Remove vertices that are now internal (between vp and vq, exclusive)
        for (let i = connectedVertices.length - 2; i > 0; i--) {
            const vertexToRemove = connectedVertices[i];
            const indexToRemove = newPeriphery.indexOf(vertexToRemove);
            if (indexToRemove > insertIndex) {
                newPeriphery.splice(indexToRemove, 1);
            } else {
                newPeriphery.splice(indexToRemove, 1);
                insertIndex--;
            }
        }
        
        // Insert new vertex after vp
        insertIndex = newPeriphery.indexOf(vpId);
        newPeriphery.splice(insertIndex + 1, 0, this.nextVertexId);
        
        this.periphery = newPeriphery;
        this.nextVertexId++;
        
        this.updateStatus();
        this.draw();
    }
    
    calculateNewVertexPosition(connectedVertices) {
        // Get positions of connected vertices
        const positions = connectedVertices.map(id => this.vertices.get(id));
        
        // Calculate centroid
        let centerX = 0, centerY = 0;
        positions.forEach(pos => {
            centerX += pos.x;
            centerY += pos.y;
        });
        centerX /= positions.length;
        centerY /= positions.length;
        
        // Calculate average distance from center
        let avgDistance = 0;
        positions.forEach(pos => {
            avgDistance += Math.sqrt((pos.x - centerX) ** 2 + (pos.y - centerY) ** 2);
        });
        avgDistance /= positions.length;
        
        // Place new vertex outside current boundary
        const angle = Math.atan2(positions[0].y - centerY, positions[0].x - centerX);
        const distance = avgDistance * 1.5; // Place outside
        
        return {
            id: this.nextVertexId,
            x: centerX + Math.cos(angle) * distance,
            y: centerY + Math.sin(angle) * distance,
            color: 1,
            visible: true
        };
    }
    
    addRandomVertex() {
        if (this.periphery.length < 2) {
            this.showMessage('Error', 'Need at least 2 vertices on periphery.');
            return;
        }
        
        // Select two random vertices from periphery
        const index1 = Math.floor(Math.random() * this.periphery.length);
        let index2 = Math.floor(Math.random() * this.periphery.length);
        while (index2 === index1) {
            index2 = Math.floor(Math.random() * this.periphery.length);
        }
        
        const vp = this.periphery[index1];
        const vq = this.periphery[index2];
        
        this.addVertexBetween(vp, vq);
    }
    
    goToVertex() {
        const input = document.getElementById('vertexLimit');
        const limit = parseInt(input.value);
        
        if (isNaN(limit) || limit < 1) {
            this.showMessage('Error', 'Please enter a valid vertex number (≥ 1).');
            return;
        }
        
        this.vertexLimit = limit;
        
        // Update visibility
        for (const [id, vertex] of this.vertices) {
            vertex.visible = id <= limit;
        }
        
        this.currentMode = `showing ≤ V${limit}`;
        this.updateStatus();
        this.draw();
    }
    
    centerGraph() {
        if (this.vertices.size === 0) return;
        
        // Find bounds of visible vertices
        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;
        
        for (const vertex of this.vertices.values()) {
            if (!vertex.visible) continue;
            minX = Math.min(minX, vertex.x);
            maxX = Math.max(maxX, vertex.x);
            minY = Math.min(minY, vertex.y);
            maxY = Math.max(maxY, vertex.y);
        }
        
        if (minX === Infinity) return;
        
        // Center the graph
        const graphWidth = maxX - minX;
        const graphHeight = maxY - minY;
        const graphCenterX = (minX + maxX) / 2;
        const graphCenterY = (minY + maxY) / 2;
        
        // Calculate zoom to fit
        const padding = 50;
        const scaleX = (this.canvasWidth - padding * 2) / graphWidth;
        const scaleY = (this.canvasHeight - padding * 2) / graphHeight;
        this.zoom = Math.min(scaleX, scaleY, 2.0);
        
        // Center pan
        this.panX = -graphCenterX * this.zoom;
        this.panY = -graphCenterY * this.zoom;
        
        this.updateStatus();
        this.draw();
    }
    
    zoomIn() {
        this.zoom = Math.min(this.zoom * 1.2, 5.0);
        this.updateStatus();
        this.draw();
    }
    
    zoomOut() {
        this.zoom = Math.max(this.zoom / 1.2, 0.1);
        this.updateStatus();
        this.draw();
    }
    
    toggleDisplay() {
        this.showIndices = !this.showIndices;
        this.draw();
    }
    
    redrawGraph() {
        // Simple redraw optimization - redistribute periphery vertices
        if (this.periphery.length < 3) return;
        
        // Calculate center of current periphery
        let centerX = 0, centerY = 0;
        this.periphery.forEach(id => {
            const vertex = this.vertices.get(id);
            centerX += vertex.x;
            centerY += vertex.y;
        });
        centerX /= this.periphery.length;
        centerY /= this.periphery.length;
        
        // Redistribute periphery vertices in a circle
        const radius = 100;
        this.periphery.forEach((id, index) => {
            const angle = (index / this.periphery.length) * 2 * Math.PI - Math.PI / 2;
            const vertex = this.vertices.get(id);
            vertex.x = centerX + Math.cos(angle) * radius;
            vertex.y = centerY + Math.sin(angle) * radius;
        });
        
        this.draw();
    }
    
    cancelSelection() {
        this.isSelectingVertices = false;
        this.selectionStep = 0;
        this.selectedVertices = [];
        this.currentMode = 'ready';
        this.canvas.style.cursor = 'grab';
        this.updateStatus();
        this.draw();
    }
    
    draw() {
        // Clear canvas
        this.ctx.clearRect(0, 0, this.canvasWidth, this.canvasHeight);
        
        // Draw edges first
        this.drawEdges();
        
        // Draw vertices
        this.drawVertices();
        
        // Draw selection highlights
        this.drawSelectionHighlights();
    }
    
    drawEdges() {
        this.ctx.strokeStyle = '#666';
        this.ctx.lineWidth = 2;
        
        for (const edgeStr of this.edges) {
            const [v1Id, v2Id] = edgeStr.split('-').map(Number);
            const v1 = this.vertices.get(v1Id);
            const v2 = this.vertices.get(v2Id);
            
            if (!v1 || !v2 || !v1.visible || !v2.visible) continue;
            
            const x1 = v1.x * this.zoom + this.panX + this.centerX;
            const y1 = v1.y * this.zoom + this.panY + this.centerY;
            const x2 = v2.x * this.zoom + this.panX + this.centerX;
            const y2 = v2.y * this.zoom + this.panY + this.centerY;
            
            // Highlight periphery edges
            const isPeripheryEdge = this.periphery.includes(v1Id) && this.periphery.includes(v2Id);
            if (isPeripheryEdge) {
                this.ctx.strokeStyle = '#9b59b6';
                this.ctx.lineWidth = 3;
            } else {
                this.ctx.strokeStyle = '#666';
                this.ctx.lineWidth = 2;
            }
            
            this.ctx.beginPath();
            this.ctx.moveTo(x1, y1);
            this.ctx.lineTo(x2, y2);
            this.ctx.stroke();
        }
    }
    
    drawVertices() {
        for (const vertex of this.vertices.values()) {
            if (!vertex.visible) continue;
            
            const x = vertex.x * this.zoom + this.panX + this.centerX;
            const y = vertex.y * this.zoom + this.panY + this.centerY;
            const radius = this.vertexRadius * this.zoom;
            
            // Vertex circle
            this.ctx.beginPath();
            this.ctx.arc(x, y, radius, 0, 2 * Math.PI);
            
            // Fill color
            this.ctx.fillStyle = this.colors[vertex.color] || this.colors[1];
            this.ctx.fill();
            
            // Border
            this.ctx.strokeStyle = '#333';
            this.ctx.lineWidth = 1;
            
            // Highlight if hovered or selected
            if (this.hoveredVertex && this.hoveredVertex.id === vertex.id) {
                this.ctx.strokeStyle = '#000';
                this.ctx.lineWidth = 3;
            }
            
            if (this.selectedVertices.includes(vertex.id)) {
                this.ctx.strokeStyle = '#ff0000';
                this.ctx.lineWidth = 3;
            }
            
            // Highlight periphery vertices during selection
            if (this.isSelectingVertices && this.periphery.includes(vertex.id)) {
                this.ctx.strokeStyle = '#9b59b6';
                this.ctx.lineWidth = 4;
            }
            
            this.ctx.stroke();
            
            // Draw text (index or color)
            this.ctx.fillStyle = '#fff';
            this.ctx.font = `${Math.max(10, radius * 0.8)}px Arial`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            
            const text = this.showIndices ? `V${vertex.id}` : vertex.color.toString();
            this.ctx.fillText(text, x, y);
        }
    }
    
    drawSelectionHighlights() {
        // Additional visual feedback can be added here
    }
    
    updateTooltip(e, vertex) {
        const tooltip = document.getElementById('tooltip');
        
        if (vertex) {
            const info = `Vertex V${vertex.id}\nColor: ${vertex.color}\nPosition: (${Math.round(vertex.x)}, ${Math.round(vertex.y)})`;
            tooltip.textContent = info;
            tooltip.style.left = (e.clientX + 10) + 'px';
            tooltip.style.top = (e.clientY - 10) + 'px';
            tooltip.classList.remove('hidden');
        } else {
            tooltip.classList.add('hidden');
        }
    }
    
    updateStatus() {
        document.getElementById('vertexCount').textContent = this.vertices.size;
        document.getElementById('edgeCount').textContent = this.edges.size;
        document.getElementById('zoomLevel').textContent = Math.round(this.zoom * 100) + '%';
        document.getElementById('currentMode').textContent = this.currentMode;
    }
    
    showMessage(title, message) {
        document.getElementById('modalTitle').textContent = title;
        document.getElementById('modalMessage').textContent = message;
        document.getElementById('messageModal').classList.remove('hidden');
    }
    
    hideModal() {
        const modal = document.getElementById('messageModal');
        if (modal) {
            modal.classList.add('hidden');
        }
    }
}

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    const graph = new PlanarTriangulatedGraph('graphCanvas');
    
    // Make it globally accessible for debugging
    window.graph = graph;
});