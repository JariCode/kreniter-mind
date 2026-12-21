import Widget from './Widget'
import './DashboardGrid.css'

function DashboardGrid({
  widgets,
  onRemoveWidget,
  onMoveWidget,
  // While true, widgets cannot be moved or removed
  disabled = false,
}) {
  function handleDragStart(event, widgetId) {
    if (disabled) {
      event.preventDefault()
      return
    }

    event.dataTransfer.setData('text/plain', widgetId)
    event.dataTransfer.effectAllowed = 'move'
  }

  function handleDragOver(event) {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
  }

  function handleDrop(event, targetWidgetId) {
    event.preventDefault()

    const draggedWidgetId = event.dataTransfer.getData('text/plain')

    if (
      disabled ||
      !draggedWidgetId ||
      draggedWidgetId === targetWidgetId
    ) {
      return
    }

    onMoveWidget(draggedWidgetId, targetWidgetId)
  }

  return (
    <section
      className="dashboard-widget-grid"
      onDragOver={handleDragOver}
    >
      {widgets.map((widget) => (
        <Widget
          key={widget.id}
          widget={widget}
          onRemove={onRemoveWidget}
          onDragStart={handleDragStart}
          onDrop={handleDrop}
          disabled={disabled}
        />
      ))}
    </section>
  )
}

export default DashboardGrid